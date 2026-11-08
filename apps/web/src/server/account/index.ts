import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { memberships, organizations, profiles, settingsAudit } from "../db/schema";
import { ErroApp } from "../erros-app";
import { log } from "../log";
import type { PdfStorage } from "../storage";

export interface AuthAdmin {
  deleteUser(id: string): Promise<void>;
}

/** Só quem é `owner` da organização altera as configurações dela ou exclui a conta. */
export async function exigirOwner(db: Db, p: { orgId: string; userId: string }): Promise<void> {
  const [m] = await db
    .select({ papel: memberships.papel })
    .from(memberships)
    .where(and(eq(memberships.orgId, p.orgId), eq(memberships.userId, p.userId)));
  if (m?.papel === "owner") return;
  // Exclusão interrompida: a organização já foi apagada e a repetição precisa poder concluir.
  if (!m) {
    const [org] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, p.orgId));
    if (!org) return;
  }
  throw new ErroApp("PROIBIDO");
}

/**
 * Exclusão de conta (LGPD): PDFs, organização (cascade: renders, chaves, pedidos, uso, vínculos),
 * perfil e, por último, o usuário no Auth. Cada passo é idempotente, então repetir após uma falha
 * parcial conclui. Só `orgId` e o motivo vão para o log (nunca o e-mail).
 */
export async function excluirConta(
  deps: { db: Db; storage: PdfStorage; authAdmin: AuthAdmin },
  p: { userId: string; orgId: string; confirmacaoEmail: string; emailDaSessao: string },
): Promise<void> {
  if (p.confirmacaoEmail.trim().toLowerCase() !== p.emailDaSessao.trim().toLowerCase()) {
    throw new ErroApp("CONFIRMACAO_INVALIDA");
  }
  try {
    await deps.storage.removerPrefixo(`${p.orgId}/`);
    await deps.db.delete(settingsAudit).where(eq(settingsAudit.alvo, p.orgId));
    await deps.db.delete(organizations).where(eq(organizations.id, p.orgId));
    await deps.db.delete(profiles).where(eq(profiles.userId, p.userId));
    await deps.authAdmin.deleteUser(p.userId);
  } catch (e) {
    log.erro("exclusao_conta_falhou", { orgId: p.orgId, motivo: e instanceof Error ? e.name : "desconhecido" });
    throw e;
  }
  log.info("conta_excluida", { orgId: p.orgId });
}

const IDIOMAS = ["pt", "en"] as const;
type Idioma = (typeof IDIOMAS)[number];
const idiomaValido = (v: unknown): v is Idioma => IDIOMAS.includes(v as Idioma);

/** Configurações da organização (o chamador já confirmou que é `owner`). */
export async function atualizarOrganizacao(
  db: Db,
  p: { orgId: string; nome: string; canhotoPadrao: boolean; idiomaPadrao: string },
): Promise<void> {
  const nome = typeof p.nome === "string" ? p.nome.trim() : "";
  if (nome.length < 1 || nome.length > 80) throw new ErroApp("VALIDACAO", "nome");
  if (!idiomaValido(p.idiomaPadrao)) throw new ErroApp("VALIDACAO", "idioma");
  await db
    .update(organizations)
    .set({ nome, canhotoPadrao: p.canhotoPadrao === true, idiomaPadrao: p.idiomaPadrao })
    .where(eq(organizations.id, p.orgId));
}

/** Perfil do próprio usuário: nome (opcional, até 80) e idioma. */
export async function atualizarPerfil(db: Db, p: { userId: string; nome: string; idioma: string }): Promise<void> {
  const nome = typeof p.nome === "string" ? p.nome.trim() : "";
  if (nome.length > 80) throw new ErroApp("VALIDACAO", "nome");
  if (!idiomaValido(p.idioma)) throw new ErroApp("VALIDACAO", "idioma");
  await db
    .update(profiles)
    .set({ nome: nome || null, idioma: p.idioma })
    .where(eq(profiles.userId, p.userId));
}
