import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { organizations, quotaRequests } from "../db/schema";
import type { EnviadorEmail } from "../email";
import { ErroApp } from "../erros-app";
import { log } from "../log";
import { usoDoMes } from "../quota";
import { aplicarLimiteOrg } from "../settings";

export type UsoPedido = "web" | "api" | "ambos";

export interface DadosPedido {
  orgId: string;
  userId: string;
  volumeMensalEstimado: number;
  uso: UsoPedido;
  telefone?: string | undefined;
  mensagem?: string | undefined;
}

const TELEFONE = /^[0-9 +()-]{1,30}$/;

function validar(p: DadosPedido): { telefone: string | null; mensagem: string | null } {
  if (!Number.isInteger(p.volumeMensalEstimado) || p.volumeMensalEstimado < 1 || p.volumeMensalEstimado > 10_000_000) {
    throw new ErroApp("VALIDACAO", "volume");
  }
  if (p.uso !== "web" && p.uso !== "api" && p.uso !== "ambos") throw new ErroApp("VALIDACAO", "uso");
  const telefone = p.telefone?.trim() || null;
  if (telefone !== null && !TELEFONE.test(telefone)) throw new ErroApp("VALIDACAO", "telefone");
  const mensagem = p.mensagem?.trim() || null;
  if (mensagem !== null && mensagem.length > 1000) throw new ErroApp("VALIDACAO", "mensagem");
  return { telefone, mensagem };
}

function ehViolacaoUnica(e: unknown): boolean {
  for (let x: unknown = e; x && typeof x === "object"; x = (x as { cause?: unknown }).cause) {
    if ((x as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

export async function criarPedido(
  db: Db,
  email: EnviadorEmail,
  p: DadosPedido,
  adminEmail: string,
  siteUrl = "https://danfy.com.br",
): Promise<{ id: string }> {
  const { telefone, mensagem } = validar(p);
  let id: string;
  try {
    const [row] = await db
      .insert(quotaRequests)
      .values({
        orgId: p.orgId,
        userId: p.userId,
        volumeMensalEstimado: p.volumeMensalEstimado,
        uso: p.uso,
        telefone,
        mensagem,
      })
      .returning({ id: quotaRequests.id });
    id = row!.id;
  } catch (e) {
    if (ehViolacaoUnica(e)) throw new ErroApp("PEDIDO_JA_ABERTO");
    throw e;
  }

  try {
    const [org] = await db
      .select({ nome: organizations.nome, slug: organizations.slug })
      .from(organizations)
      .where(eq(organizations.id, p.orgId));
    const uso = await usoDoMes(db, p.orgId, new Date());
    const linhas = [
      `Organização: ${org?.nome ?? "?"} (${org?.slug ?? "?"})`,
      `Uso do mês: ${uso.usado} de ${uso.limite} gerações`,
      `Volume mensal estimado: ${p.volumeMensalEstimado}`,
      `Uso pretendido: ${p.uso}`,
      ...(telefone ? [`Telefone: ${telefone}`] : []),
      ...(mensagem ? ["", "Mensagem:", mensagem] : []),
      "",
      `Atender ou recusar: ${siteUrl}/pt/admin/pedidos`,
    ];
    await email.enviar({
      para: adminEmail,
      assunto: `Danfy — pedido de limite: ${org?.nome ?? "organização"}`,
      texto: linhas.join("\n"),
    });
  } catch {
    // O pedido já existe e aparece no admin; o aviso é só conveniência.
    log.erro("pedido_limite_email_falhou", { orgId: p.orgId });
  }
  return { id };
}

export async function pedidoAberto(db: Db, orgId: string): Promise<{ id: string; criadoEm: Date } | null> {
  const [r] = await db
    .select({ id: quotaRequests.id, criadoEm: quotaRequests.criadoEm })
    .from(quotaRequests)
    .where(and(eq(quotaRequests.orgId, orgId), eq(quotaRequests.status, "aberto")));
  return r ?? null;
}

export async function atenderPedido(db: Db, p: { id: string; limite: number; por: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const [r] = await tx
      .select({ orgId: quotaRequests.orgId, status: quotaRequests.status })
      .from(quotaRequests)
      .where(eq(quotaRequests.id, p.id))
      .for("update");
    if (!r || r.status !== "aberto") throw new ErroApp("VALIDACAO", "pedido");
    await aplicarLimiteOrg(tx, { orgId: r.orgId, limite: p.limite, por: p.por });
    await tx
      .update(quotaRequests)
      .set({ status: "atendido", limiteAplicado: p.limite, resolvidoPor: p.por, resolvidoEm: new Date() })
      .where(eq(quotaRequests.id, p.id));
  });
}

export async function recusarPedido(db: Db, p: { id: string; motivo?: string; por: string }): Promise<void> {
  const motivo = p.motivo?.trim() || null;
  if (motivo !== null && motivo.length > 500) throw new ErroApp("VALIDACAO", "motivo");
  const r = await db
    .update(quotaRequests)
    .set({ status: "recusado", motivoRecusa: motivo, resolvidoPor: p.por, resolvidoEm: new Date() })
    .where(and(eq(quotaRequests.id, p.id), eq(quotaRequests.status, "aberto")))
    .returning({ id: quotaRequests.id });
  if (r.length === 0) throw new ErroApp("VALIDACAO", "pedido");
}
