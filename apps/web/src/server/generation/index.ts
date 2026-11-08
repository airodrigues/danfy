import { createHash, randomUUID } from "node:crypto";
import { DanfyError, LAYOUT_VERSAO, MOTOR_VERSAO, type RenderResult } from "@danfy/core";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { organizations, renders } from "../db/schema";
import type { Identidade } from "../identity/session";
import { log } from "../log";
import { reservarCota, type AlvoCota, type Reserva } from "../quota";
import type { RenderFn } from "../render/pool";
import { lerSettings } from "../settings";
import { caminhoPdf, type PdfStorage } from "../storage";

export type Situacao = "normal" | "cancelada" | "substituida";

export interface GerarDeps {
  db: Db;
  storage: PdfStorage;
  render: RenderFn;
  agora: () => Date;
}

export interface PedidoGeracao {
  identidade: Identidade;
  xml: Uint8Array;
  eventoXml?: Uint8Array;
  situacao?: Situacao;
  canhoto?: boolean;
  requestId: string;
}

export interface ResultadoGeracao {
  renderId: string | null;
  resultado: RenderResult;
  /** Caminho do PDF no storage (somente org). */
  pdfPath: string | null;
  cota: { limite: number; restante: number };
}

const DIA_MS = 86_400_000;

function alvoDaCota(i: Identidade): AlvoCota {
  if ("ipHash" in i) return { tipo: "anon", ipHash: i.ipHash };
  if ("apiKeyId" in i) return { tipo: "org", orgId: i.orgId, apiKeyId: i.apiKeyId };
  return { tipo: "org", orgId: i.orgId };
}

function paraDanfyError(e: unknown): DanfyError {
  // Qualquer outra falha vira ERRO_INTERNO sem repassar a mensagem original (pode conter dados do XML).
  return e instanceof DanfyError ? e : new DanfyError("ERRO_INTERNO");
}

export async function gerarDanfse(deps: GerarDeps, pedido: PedidoGeracao): Promise<ResultadoGeracao> {
  const { db, storage } = deps;
  const inicio = deps.agora();
  const { identidade } = pedido;
  const orgId = "orgId" in identidade ? identidade.orgId : undefined;
  const canal = identidade.canal;
  const xmlSha256 = createHash("sha256").update(pedido.xml).digest("hex");
  const campos = { requestId: pedido.requestId, canal, xmlSha256, ...(orgId ? { orgId } : {}) };

  const devolver = async (r: Reserva): Promise<void> => {
    try {
      await r.devolver();
    } catch {
      log.erro("geracao", { ...campos, motivo: "DEVOLVER" });
    }
  };

  let cfg: Awaited<ReturnType<typeof lerSettings>>;
  let reserva: Reserva;
  try {
    cfg = await lerSettings(db);
    reserva = await reservarCota(db, alvoDaCota(identidade), inicio);
  } catch (e) {
    const erro = paraDanfyError(e);
    // Falha de infraestrutura (banco/armazenamento) é erro; limite excedido e afins seguem como info.
    const nivel = erro.codigo === "ERRO_INTERNO" ? log.erro : log.info;
    nivel("geracao", { ...campos, codigo: erro.codigo, duracaoMs: deps.agora().getTime() - inicio.getTime() });
    throw erro;
  }

  let resultado: RenderResult;
  try {
    let canhoto = pedido.canhoto;
    if (canhoto === undefined) {
      if (orgId) {
        const [o] = await db
          .select({ c: organizations.canhotoPadrao })
          .from(organizations)
          .where(eq(organizations.id, orgId));
        canhoto = o?.c ?? false;
      } else {
        canhoto = false;
      }
    }
    resultado = await deps.render({
      xml: pedido.xml,
      ...(pedido.eventoXml ? { eventoXml: pedido.eventoXml } : {}),
      options: {
        maxBytes: cfg.xml_tamanho_max,
        canhoto,
        ...(pedido.situacao ? { situacao: pedido.situacao } : {}),
      },
    });
  } catch (e) {
    await devolver(reserva);
    const erro = paraDanfyError(e);
    if (orgId) {
      try {
        await db.insert(renders).values({
          orgId,
          userId: "userId" in identidade ? identidade.userId : null,
          apiKeyId: "apiKeyId" in identidade ? identidade.apiKeyId : null,
          canal,
          status: "erro",
          codigoErro: erro.codigo,
          requestId: pedido.requestId,
          xmlSha256,
          layoutVersao: LAYOUT_VERSAO,
          motorVersao: MOTOR_VERSAO,
          duracaoMs: deps.agora().getTime() - inicio.getTime(),
          expiraEm: new Date(inicio.getTime() + cfg.retencao_dias * DIA_MS),
        });
      } catch {
        log.erro("historico", { ...campos, motivo: "INSERT_ERRO" });
      }
    }
    log.info("geracao", { ...campos, codigo: erro.codigo, duracaoMs: deps.agora().getTime() - inicio.getTime() });
    throw erro;
  }

  const cota = { limite: reserva.limite, restante: reserva.restante };
  let renderId: string | null = null;
  let pdfPath: string | null = null;

  if (orgId) {
    renderId = randomUUID();
    const caminho = caminhoPdf(orgId, renderId, inicio);
    pdfPath = caminho;
    const m = resultado.metadados;
    let gravouPdf = false;
    try {
      await storage.put(caminho, resultado.pdf);
      gravouPdf = true;
      await db.insert(renders).values({
        id: renderId,
        orgId,
        userId: "userId" in identidade ? identidade.userId : null,
        apiKeyId: "apiKeyId" in identidade ? identidade.apiKeyId : null,
        canal,
        status: "sucesso",
        requestId: pedido.requestId,
        chave: m.chave,
        numero: m.numero,
        competencia: m.competencia,
        prestadorDoc: m.prestadorDoc,
        prestadorNome: m.prestadorNome,
        tomadorDoc: m.tomadorDoc ?? null,
        tomadorNome: m.tomadorNome ?? null,
        valorLiquido: m.valorLiquidoCentavos === undefined ? null : Number(m.valorLiquidoCentavos),
        tpAmb: m.tpAmb,
        situacao: resultado.situacao,
        situacaoOrigem: resultado.situacaoOrigem,
        xmlSha256: resultado.xmlSha256,
        pdfPath: caminho,
        pdfBytes: resultado.pdf.length,
        layoutVersao: resultado.layoutVersao,
        motorVersao: resultado.motorVersao,
        duracaoMs: resultado.duracaoMs,
        expiraEm: new Date(inicio.getTime() + cfg.retencao_dias * DIA_MS),
      });
    } catch {
      await devolver(reserva);
      if (gravouPdf) {
        await storage.remover([caminho]).catch(() => log.erro("geracao", { ...campos, motivo: "PDF_ORFAO" }));
      }
      log.erro("geracao", { ...campos, codigo: "ERRO_INTERNO", motivo: "PERSISTENCIA" });
      throw new DanfyError("ERRO_INTERNO", { motivo: "PERSISTENCIA" });
    }
  }

  log.info("geracao", { ...campos, duracaoMs: resultado.duracaoMs });
  return { renderId, resultado, pdfPath, cota };
}
