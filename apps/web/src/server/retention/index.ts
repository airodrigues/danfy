import { createHash, timingSafeEqual } from "node:crypto";
import { and, asc, gt, inArray, lt } from "drizzle-orm";
import type { Db } from "../db/client";
import { anonUsage, apiKeyRate, renders, usageMonthly } from "../db/schema";
import { log } from "../log";
import { diaBrasilia, periodoBrasilia } from "../quota/tempo";
import type { PdfStorage } from "../storage";

const LOTE = 500;
const DIA_MS = 86_400_000;

export interface ResultadoRetencao {
  pdfsRemovidos: number;
  rendersRemovidos: number;
  /** Lotes cujo storage falhou: suas linhas foram mantidas para a próxima execução. */
  lotesFalhos: number;
}

/** `AAAA-MM` de `meses` meses antes do período de `agora` (Brasília). */
function periodoMenos(agora: Date, meses: number): string {
  const [a, m] = periodoBrasilia(agora).split("-").map(Number) as [number, number];
  const idx = a * 12 + (m - 1) - meses;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/**
 * Retenção diária: remove objetos do storage e só então as linhas, em lotes de 500 (paginação por id,
 * para que um lote com falha seja pulado sem travar os demais). Idempotente.
 */
export async function executarRetencao(
  deps: { db: Db; storage: PdfStorage },
  agora: Date,
): Promise<ResultadoRetencao> {
  const { db, storage } = deps;
  let pdfsRemovidos = 0;
  let rendersRemovidos = 0;
  let lotesFalhos = 0;
  let cursor: string | undefined;

  // Contadores primeiro (baratos): um backlog grande de renders não pode deixá-los sem limpeza.
  await db.delete(apiKeyRate).where(lt(apiKeyRate.minuto, new Date(agora.getTime() - DIA_MS)));
  await db.delete(anonUsage).where(lt(anonUsage.dia, diaBrasilia(new Date(agora.getTime() - 2 * DIA_MS))));
  await db.delete(usageMonthly).where(lt(usageMonthly.periodo, periodoMenos(agora, 13)));

  for (;;) {
    const lote = await db
      .select({ id: renders.id, pdfPath: renders.pdfPath })
      .from(renders)
      .where(and(lt(renders.expiraEm, agora), cursor ? gt(renders.id, cursor) : undefined))
      .orderBy(asc(renders.id))
      .limit(LOTE);
    if (lote.length === 0) break;
    cursor = lote[lote.length - 1]!.id;

    const paths = lote.map((r) => r.pdfPath).filter((p): p is string => !!p);
    try {
      await storage.remover(paths);
    } catch {
      lotesFalhos++;
      log.erro("retencao_lote_falhou", { codigo: "ERRO_INTERNO", motivo: "STORAGE" });
      if (lote.length < LOTE) break;
      continue;
    }
    await db.delete(renders).where(
      inArray(
        renders.id,
        lote.map((r) => r.id),
      ),
    );
    pdfsRemovidos += paths.length;
    rendersRemovidos += lote.length;
    if (lote.length < LOTE) break;
  }

  return { pdfsRemovidos, rendersRemovidos, lotesFalhos };
}

function iguaisEmTempoConstante(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Autentica o cron (`Authorization: Bearer <CRON_SECRET>`) e executa. Sem segredo configurado, nega tudo. */
export async function tratarCron(
  req: Request,
  secret: string | undefined,
  rodar: () => Promise<ResultadoRetencao>,
): Promise<Response> {
  const recebido = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!secret || !recebido || !iguaisEmTempoConstante(recebido, secret)) {
    return Response.json({ codigo: "NAO_AUTENTICADO" }, { status: 401 });
  }
  try {
    const r = await rodar();
    return Response.json(r, { status: r.lotesFalhos > 0 ? 500 : 200 });
  } catch {
    log.erro("retencao_falhou", { codigo: "ERRO_INTERNO" });
    return Response.json({ codigo: "ERRO_INTERNO" }, { status: 500 });
  }
}
