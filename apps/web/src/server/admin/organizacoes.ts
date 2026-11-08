import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { ErroApp } from "../erros-app";
import type { Sessao } from "../identity/session";
import { periodoBrasilia } from "../quota/tempo";
import { atenderPedido, recusarPedido } from "../quota-requests";
import { definirLimiteOrg, lerSettings } from "../settings";

export interface OrgAdmin {
  id: string;
  nome: string;
  slug: string;
  emailDono: string | null;
  usado: number;
  limiteEfetivo: number;
  override: number | null;
}

export type StatusPedidoFiltro = "aberto" | "atendido" | "recusado" | "todos";

export interface PedidoAdmin {
  id: string;
  orgId: string;
  orgNome: string;
  volumeMensalEstimado: number;
  uso: "web" | "api" | "ambos";
  usado: number;
  limiteEfetivo: number;
  email: string | null;
  telefone: string | null;
  mensagem: string | null;
  status: "aberto" | "atendido" | "recusado";
  limiteAplicado: number | null;
  motivoRecusa: string | null;
  criadoEm: Date;
}

const MAX = 50;

/** `db.execute` devolve `{ rows }` no PGlite e um array no postgres-js. */
function linhasDe<T>(r: unknown): T[] {
  return (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? [])) as T[];
}

/** Escapa os curingas do LIKE para a busca ser sempre literal. */
export function escaparLike(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validarUuid(v: unknown, campo: string): asserts v is string {
  if (typeof v !== "string" || !UUID.test(v)) throw new ErroApp("VALIDACAO", campo);
}

function validarLimite(v: unknown, anulavel: boolean): void {
  if (v === null && anulavel) return;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 1_000_000) throw new ErroApp("VALIDACAO", "limite");
}

/** Só admin com segundo fator; defesa em profundidade além da guarda das páginas e ações. */
export function exigirSessaoAdmin(sessao: Sessao | null | undefined): asserts sessao is Sessao {
  if (!sessao || !sessao.isAdmin || sessao.aal !== "aal2") throw new ErroApp("PROIBIDO");
}

/** Leitura global: o chamador já checou admin + aal2 e passa o banco com a service role. */
export async function buscarOrganizacoes(db: Db, q: string, agora: Date): Promise<OrgAdmin[]> {
  const periodo = periodoBrasilia(agora);
  const cfg = await lerSettings(db);
  const termo = q.trim();
  const padrao = `%${escaparLike(termo)}%`;
  const filtro =
    termo === ""
      ? sql``
      : sql`where o.nome ilike ${padrao} escape '\\' or o.slug ilike ${padrao} escape '\\'
          or dono.email ilike ${padrao} escape '\\'`;
  const r = await db.execute(sql`
    select o.id, o.nome, o.slug, dono.email as email_dono, o.limite_mensal_override as override,
           coalesce(um.quantidade, 0)::int as usado
    from organizations o
    left join lateral (
      select u.email from memberships ms join auth.users u on u.id = ms.user_id
      where ms.org_id = o.id and ms.papel = 'owner' order by u.created_at, u.id limit 1
    ) dono on true
    left join usage_monthly um on um.org_id = o.id and um.periodo = ${periodo}
    ${filtro}
    order by o.criado_em desc, o.id
    limit ${MAX}`);
  return linhasDe<{
    id: string;
    nome: string;
    slug: string;
    email_dono: string | null;
    override: number | null;
    usado: number;
  }>(r).map((l) => ({
    id: l.id,
    nome: l.nome,
    slug: l.slug,
    emailDono: l.email_dono,
    usado: Number(l.usado),
    override: l.override === null ? null : Number(l.override),
    limiteEfetivo: l.override === null ? cfg.gratis_limite_mensal : Number(l.override),
  }));
}

export async function listarPedidos(db: Db, status: StatusPedidoFiltro, agora: Date): Promise<PedidoAdmin[]> {
  const periodo = periodoBrasilia(agora);
  const cfg = await lerSettings(db);
  const filtro = status === "todos" ? sql`` : sql`where qr.status = ${status}`;
  const r = await db.execute(sql`
    select qr.id, qr.org_id, o.nome as org_nome, qr.volume_mensal_estimado as volume, qr.uso::text as uso,
           qr.telefone, qr.mensagem, qr.status::text as status, qr.limite_aplicado, qr.motivo_recusa, qr.criado_em,
           u.email, o.limite_mensal_override as override, coalesce(um.quantidade, 0)::int as usado
    from quota_requests qr
    join organizations o on o.id = qr.org_id
    left join auth.users u on u.id = qr.user_id
    left join usage_monthly um on um.org_id = qr.org_id and um.periodo = ${periodo}
    ${filtro}
    order by qr.criado_em desc, qr.id
    limit 200`);
  return linhasDe<Record<string, unknown>>(r).map((l) => ({
    id: String(l["id"]),
    orgId: String(l["org_id"]),
    orgNome: String(l["org_nome"]),
    volumeMensalEstimado: Number(l["volume"]),
    uso: l["uso"] as PedidoAdmin["uso"],
    usado: Number(l["usado"]),
    limiteEfetivo: l["override"] === null ? cfg.gratis_limite_mensal : Number(l["override"]),
    email: (l["email"] as string | null) ?? null,
    telefone: (l["telefone"] as string | null) ?? null,
    mensagem: (l["mensagem"] as string | null) ?? null,
    status: l["status"] as PedidoAdmin["status"],
    limiteAplicado: l["limite_aplicado"] === null ? null : Number(l["limite_aplicado"]),
    motivoRecusa: (l["motivo_recusa"] as string | null) ?? null,
    criadoEm: new Date(l["criado_em"] as string | Date),
  }));
}

/** Define (número) ou remove (null) o limite especial de uma organização. */
export async function aplicarLimiteEspecial(
  db: Db,
  sessao: Sessao | null,
  p: { orgId: string; limite: number | null },
): Promise<void> {
  exigirSessaoAdmin(sessao);
  validarUuid(p.orgId, "orgId");
  validarLimite(p.limite, true);
  await definirLimiteOrg(db, { orgId: p.orgId, limite: p.limite, por: sessao.userId });
}

export async function atenderPedidoAdmin(
  db: Db,
  sessao: Sessao | null,
  p: { id: string; limite: number },
): Promise<void> {
  exigirSessaoAdmin(sessao);
  validarUuid(p.id, "pedido");
  validarLimite(p.limite, false);
  await atenderPedido(db, { id: p.id, limite: p.limite, por: sessao.userId });
}

export async function recusarPedidoAdmin(
  db: Db,
  sessao: Sessao | null,
  p: { id: string; motivo?: string },
): Promise<void> {
  exigirSessaoAdmin(sessao);
  validarUuid(p.id, "pedido");
  await recusarPedido(db, { id: p.id, ...(p.motivo ? { motivo: p.motivo } : {}), por: sessao.userId });
}
