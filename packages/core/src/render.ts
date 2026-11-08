import { createHash } from "node:crypto";
import { detectDocument } from "./detect.js";
import { parseEvento } from "./documents/danfse/event.js";
import { mapDanfse } from "./documents/danfse/map.js";
import type { DocumentoMetadados } from "./documents/danfse/model.js";
import { DanfyError, type Locale } from "./errors.js";
import { computeLayout } from "./layout/flow.js";
import { medidorArimo } from "./pdf/measure.js";
import { drawDanfse, type Situacao } from "./pdf/draw.js";
import { LAYOUT_VERSAO, MOTOR_VERSAO } from "./version.js";
import { SIGNATARIO_SISTEMA_NACIONAL_NFSE, verifySignature, type SignerPolicy } from "./validation/signature.js";
import { loadIcpBrasilTrustStore, type TrustStore } from "./validation/trust-store.js";
import { validateXsd } from "./validation/xsd.js";
import { decodeXml, loadXml } from "./xml/load.js";
import { text } from "./xml/query.js";

const MAX_BYTES_PADRAO = 1_048_576;

const SITUACOES: readonly Situacao[] = ["normal", "cancelada", "substituida"];

export interface RenderOptions {
  /**
   * Situação manual (padrão "normal"); com `eventoXml`, a do evento prevalece. Valor fora de
   * "normal" | "cancelada" | "substituida" é erro de programação do chamador: `TypeError("situacao inválida")`,
   * lançado antes de qualquer processamento (não é DanfyError).
   */
  situacao?: Situacao;
  /** Padrão `false`. */
  canhoto?: boolean;
  /** Padrão 1_048_576 bytes (vale para o XML da nota e para o do evento). */
  maxBytes?: number;
  /**
   * Reservado para mensagens: hoje sem efeito em `render` (o PDF é sempre pt-BR e os erros carregam códigos).
   * Para texto ao usuário, use `mensagem(erro.codigo, locale, erro.detalhes)`.
   */
  locale?: Locale;
}

export interface RenderInput {
  xml: string | Uint8Array;
  eventoXml?: string | Uint8Array;
  options?: RenderOptions;
}

export interface RenderDeps {
  /** Padrão: ICP-Brasil embutido. A data de verificação da assinatura é o `dhProc` da própria nota/evento. */
  trustStore?: TrustStore;
  /** Política de signatário (padrão: Sistema Nacional NFS-e); usada na NFS-e e no evento. */
  signer?: SignerPolicy;
}

export interface RenderResult {
  pdf: Uint8Array;
  metadados: DocumentoMetadados;
  situacao: Situacao;
  situacaoOrigem: "evento" | "manual" | null;
  xmlSha256: string;
  layoutVersao: string;
  motorVersao: string;
  duracaoMs: number;
  avisos: string[];
}

type Etapa = "carga" | "layout" | "desenho";

/** Passa DanfyError adiante; qualquer outra exceção vira ERRO_RENDERIZACAO (layout/desenho) ou ERRO_INTERNO. */
async function etapa<T>(nome: Etapa, fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DanfyError) throw e;
    const codigo = nome === "carga" ? "ERRO_INTERNO" : "ERRO_RENDERIZACAO";
    throw new DanfyError(codigo, { etapa: nome }, { cause: e });
  }
}

/** Implementação única; `verificarAssinatura=false` só é alcançável via `@danfy/core/testing`. */
export async function renderInterno(
  input: RenderInput,
  deps: RenderDeps,
  verificarAssinatura: boolean,
): Promise<RenderResult> {
  const inicio = performance.now();
  const opts = input.options ?? {};
  if (opts.situacao !== undefined && !SITUACOES.includes(opts.situacao)) throw new TypeError("situacao inválida");
  const maxBytes = opts.maxBytes ?? MAX_BYTES_PADRAO;
  const signer = deps.signer ?? SIGNATARIO_SISTEMA_NACIONAL_NFSE;
  const avisos: string[] = [];
  let store: TrustStore | undefined = deps.trustStore;
  const trustStore = (): TrustStore => (store ??= loadIcpBrasilTrustStore());

  const { model, situacao, situacaoOrigem, xmlSha256 } = await etapa("carga", async () => {
    const doc = loadXml(input.xml, { maxBytes });
    const detectado = detectDocument(doc);
    await validateXsd(decodeXml(input.xml), "nfse-1.01");

    if (verificarAssinatura) {
      const at = new Date(text(detectado.infNFSe, "dhProc") ?? "invalido");
      verifySignature(doc, detectado.infNFSe, trustStore(), { at, signer });
    }

    let sit: Situacao = "normal";
    let origem: "evento" | "manual" | null = null;
    const manual = opts.situacao ?? "normal";
    if (input.eventoXml !== undefined) {
      sit = await parseEvento(input.eventoXml, detectado.chave, trustStore(), {
        maxBytes,
        signer,
      });
      origem = "evento";
      if (manual !== "normal" && manual !== sit) avisos.push("SITUACAO_MANUAL_IGNORADA");
    } else if (manual !== "normal") {
      sit = manual;
      origem = "manual";
    }

    const bytes = typeof input.xml === "string" ? Buffer.from(input.xml, "utf8") : input.xml;
    return {
      model: mapDanfse(detectado.infNFSe),
      situacao: sit,
      situacaoOrigem: origem,
      xmlSha256: createHash("sha256").update(bytes).digest("hex"),
    };
  });

  const layout = await etapa("layout", async () =>
    computeLayout(model, { canhoto: opts.canhoto ?? false, medir: await medidorArimo() }),
  );
  const pdf = await etapa("desenho", () => drawDanfse(layout, model, situacao));

  return {
    pdf,
    metadados: model.metadados,
    situacao,
    situacaoOrigem,
    xmlSha256,
    layoutVersao: LAYOUT_VERSAO,
    motorVersao: MOTOR_VERSAO,
    duracaoMs: Math.round(performance.now() - inicio),
    avisos,
  };
}

/** Gera o DANFSe: carga → tipo → XSD → assinatura → evento → mapeamento → layout → desenho. */
export function render(input: RenderInput, deps: RenderDeps = {}): Promise<RenderResult> {
  return renderInterno(input, deps, true);
}
