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
  if (m?.papel !== "owner") throw new ErroApp("PROIBIDO");
}

/** Sem nenhuma organização vinculada (estado deixado por uma exclusão interrompida). */
export async function usuarioSemVinculo(db: Db, userId: string): Promise<boolean> {
  const r = await db.select({ orgId: memberships.orgId }).from(memberships).where(eq(memberships.userId, userId)).limit(1);
  return r.length === 0;
}

const ESPERAS_MS = [200, 800];
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Até 3 tentativas com espera curta: o Auth pode falhar de forma passageira. */
async function apagarUsuario(
  authAdmin: AuthAdmin,
  userId: string,
  esperar: (ms: number) => Promise<void>,
): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await authAdmin.deleteUser(userId);
      return;
    } catch (e) {
      if (i >= ESPERAS_MS.length) throw e;
      await esperar(ESPERAS_MS[i]!);
    }
  }
}

const mesmoEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Exclusão de conta (LGPD): PDFs, organização (cascade: renders, chaves, pedidos, uso, vínculos),
 * PDFs de novo (gerações da API em andamento podem ter gravado depois), perfil e, por último, o usuário
 * no Auth. Cada passo é idempotente, então repetir após uma falha parcial conclui. Só orgId, userId
 * (UUID) e o motivo vão para o log (nunca o e-mail).
 */
export async function excluirConta(
  deps: { db: Db; storage: PdfStorage; authAdmin: AuthAdmin; esperar?: (ms: number) => Promise<void> },
  p: { userId: string; orgId: string; confirmacaoEmail: string; emailDaSessao: string },
): Promise<void> {
  if (!p.emailDaSessao.trim()) throw new ErroApp("VALIDACAO", "email");
  if (!mesmoEmail(p.confirmacaoEmail, p.emailDaSessao)) throw new ErroApp("CONFIRMACAO_INVALIDA");
  try {
    const prefixo = `${p.orgId}/`;
    await deps.storage.removerPrefixo(prefixo);
    await deps.db.delete(settingsAudit).where(eq(settingsAudit.alvo, p.orgId));
    await deps.db.delete(organizations).where(eq(organizations.id, p.orgId));
    await deps.storage.removerPrefixo(prefixo);
    await deps.db.delete(profiles).where(eq(profiles.userId, p.userId));
    await apagarUsuario(deps.authAdmin, p.userId, deps.esperar ?? dormir);
  } catch (e) {
    log.erro("exclusao_conta_falhou", {
      orgId: p.orgId,
      userId: p.userId,
      motivo: e instanceof Error ? e.name : "desconhecido",
    });
    throw e;
  }
  log.info("conta_excluida", { orgId: p.orgId });
}

/**
 * Conclui uma exclusão interrompida: o usuário do Auth ainda existe, mas a organização já foi apagada
 * (sem vínculo, não há sessão de app). Só roda para quem não tem mais nenhum vínculo.
 */
export async function concluirExclusao(
  deps: { db: Db; authAdmin: AuthAdmin; esperar?: (ms: number) => Promise<void> },
  p: { userId: string; confirmacaoEmail: string; emailDoUsuario: string },
): Promise<void> {
  if (!p.emailDoUsuario.trim()) throw new ErroApp("VALIDACAO", "email");
  if (!mesmoEmail(p.confirmacaoEmail, p.emailDoUsuario)) throw new ErroApp("CONFIRMACAO_INVALIDA");
  if (!(await usuarioSemVinculo(deps.db, p.userId))) throw new ErroApp("PROIBIDO");
  try {
    await deps.db.delete(profiles).where(eq(profiles.userId, p.userId));
    await apagarUsuario(deps.authAdmin, p.userId, deps.esperar ?? dormir);
  } catch (e) {
    log.erro("exclusao_conta_falhou", { userId: p.userId, motivo: e instanceof Error ? e.name : "desconhecido" });
    throw e;
  }
  log.info("conta_excluida", { userId: p.userId });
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
