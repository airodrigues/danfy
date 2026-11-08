import { eq } from "drizzle-orm";
import { registrarAuditoria } from "../audit";
import type { Db } from "../db/client";
import { organizations, settings } from "../db/schema";
import { ErroApp } from "../erros-app";

export type SettingsNumericas = {
  anon_limite_diario: number;
  gratis_limite_mensal: number;
  retencao_dias: number;
  xml_tamanho_max: number;
  api_rajada_por_minuto: number;
};

export type SettingsTexto = {
  /** E-mail público de contato (Privacidade e Termos). Obrigatório. */
  contato_email: string;
  /** Destino dos avisos de "Preciso de mais". Vazio = usa a variável de ambiente ADMIN_NOTIFY_EMAIL. Nunca público. */
  aviso_email: string;
};

export type Settings = SettingsNumericas & SettingsTexto;

/** O que as páginas públicas podem receber: nunca inclui `aviso_email`. */
export type SettingsPublicas = Omit<Settings, "aviso_email">;

/** Valor inicial do contato público, até o administrador definir o real em Admin → Limites. */
export const CONTATO_PADRAO = "contato@danfy.app.br";

export const PADROES: Settings = {
  anon_limite_diario: 10,
  gratis_limite_mensal: 100,
  retencao_dias: 90,
  xml_tamanho_max: 1_048_576,
  api_rajada_por_minuto: 60,
  contato_email: CONTATO_PADRAO,
  aviso_email: "",
};

export const CHAVES_TEXTO = ["contato_email", "aviso_email"] as const satisfies readonly (keyof SettingsTexto)[];

export const FAIXAS: Record<keyof SettingsNumericas, readonly [number, number]> = {
  anon_limite_diario: [0, 10_000],
  gratis_limite_mensal: [0, 1_000_000],
  retencao_dias: [1, 3650],
  xml_tamanho_max: [1024, 4_194_304],
  api_rajada_por_minuto: [1, 10_000],
};

const TTL_MS = 60_000;

// Cache por instância de Db (não vaza entre bancos/testes). `epoca` invalida todos de uma vez.
let cache = new WeakMap<Db, { valor: Settings; expira: number; epoca: number }>();
let epoca = 0;

/** Esvazia o cache (testes e invalidação explícita). */
export function limparCacheSettings(): void {
  epoca++;
  cache = new WeakMap();
}

async function lerDoBanco(db: Db): Promise<Settings> {
  const rows = await db.select().from(settings);
  const r: Settings = { ...PADROES };
  for (const row of rows) {
    if (Object.hasOwn(FAIXAS, row.chave) && typeof row.valor === "number") {
      r[row.chave as keyof SettingsNumericas] = row.valor;
    } else if (ehChaveTexto(row.chave) && typeof row.valor === "string") {
      // E-mail corrompido no banco não pode quebrar a leitura: fica o padrão.
      if (normalizarEmail(row.chave, row.valor) !== null) r[row.chave] = row.valor;
    }
  }
  return r;
}

/** `agora` (ms) existe para os testes controlarem o TTL. */
export async function lerSettings(db: Db, agora: number = Date.now()): Promise<Settings> {
  const c = cache.get(db);
  if (c && c.epoca === epoca && c.expira > agora) return c.valor;
  const valor = await lerDoBanco(db);
  cache.set(db, { valor, expira: agora + TTL_MS, epoca });
  return valor;
}

const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

function ehChaveTexto(chave: string): chave is keyof SettingsTexto {
  return (CHAVES_TEXTO as readonly string[]).includes(chave);
}

/** E-mail aparado, até 254 caracteres. `aviso_email` aceita vazio; `contato_email` não. `null` = inválido. */
function normalizarEmail(chave: keyof SettingsTexto, valor: string): string | null {
  const v = valor.trim();
  if (v === "") return chave === "aviso_email" ? "" : null;
  return v.length <= 254 && EMAIL_RE.test(v) ? v : null;
}

/** Valida e devolve o valor normalizado (e-mails aparados). Lança ErroApp VALIDACAO com o nome da chave. */
function validarSetting(chave: string, valor: unknown): number | string {
  if (ehChaveTexto(chave)) {
    const e = typeof valor === "string" ? normalizarEmail(chave, valor) : null;
    if (e === null) throw new ErroApp("VALIDACAO", chave);
    return e;
  }
  // hasOwn: chaves herdadas (constructor, toString, __proto__) não são settings.
  const faixa = Object.hasOwn(FAIXAS, chave) ? FAIXAS[chave as keyof SettingsNumericas] : undefined;
  if (!faixa || typeof valor !== "number" || !Number.isInteger(valor) || valor < faixa[0] || valor > faixa[1]) {
    throw new ErroApp("VALIDACAO", chave);
  }
  return valor;
}

/** Corpo de `alterarSetting`, para rodar dentro de uma transação já aberta pelo chamador. */
async function aplicarSetting(
  tx: Pick<Db, "insert" | "select" | "update">,
  p: { chave: keyof Settings; valor: number | string; por: string },
): Promise<void> {
  const [atual] = await tx.select().from(settings).where(eq(settings.chave, p.chave));
  const de = atual?.valor ?? PADROES[p.chave];
  await tx
    .insert(settings)
    .values({ chave: p.chave, valor: p.valor, atualizadoPor: p.por })
    .onConflictDoUpdate({
      target: settings.chave,
      set: { valor: p.valor, atualizadoPor: p.por, atualizadoEm: new Date() },
    });
  await registrarAuditoria(tx, { alvo: "global", chave: p.chave, de, para: p.valor, por: p.por });
}

export async function alterarSetting(
  db: Db,
  p: { chave: keyof Settings; valor: number | string; por: string },
): Promise<void> {
  const valor = validarSetting(p.chave, p.valor);
  await db.transaction((tx) => aplicarSetting(tx, { ...p, valor }));
  limparCacheSettings();
}

/** Várias chaves de uma vez, tudo ou nada: valida todas e grava numa única transação. */
export async function alterarSettings(db: Db, valores: unknown, por: string): Promise<void> {
  if (typeof valores !== "object" || valores === null || Array.isArray(valores)) {
    throw new ErroApp("VALIDACAO", "valores");
  }
  const pares = Object.entries(valores).map(([chave, valor]) => [chave, validarSetting(chave, valor)] as const);
  await db.transaction(async (tx) => {
    for (const [chave, valor] of pares) await aplicarSetting(tx, { chave: chave as keyof Settings, valor, por });
  });
  limparCacheSettings();
}

/** Destino dos avisos de pedido de limite: o da tela de Limites; vazio = `fallback` (variável de ambiente). */
export async function lerEmailAviso(db: Db, fallback: string): Promise<string> {
  return (await lerSettings(db)).aviso_email || fallback;
}

/** Corpo de `definirLimiteOrg`, para rodar dentro de uma transação já aberta pelo chamador. */
export async function aplicarLimiteOrg(
  tx: Pick<Db, "insert" | "select" | "update">,
  p: { orgId: string; limite: number | null; por: string },
): Promise<void> {
  if (p.limite !== null && (!Number.isInteger(p.limite) || p.limite < 0 || p.limite > 1_000_000)) {
    throw new ErroApp("VALIDACAO", "limite");
  }
  const [org] = await tx
    .select({ limite: organizations.limiteMensalOverride })
    .from(organizations)
    .where(eq(organizations.id, p.orgId))
    .for("update");
  if (!org) throw new ErroApp("VALIDACAO", "orgId");
  await tx.update(organizations).set({ limiteMensalOverride: p.limite }).where(eq(organizations.id, p.orgId));
  await registrarAuditoria(tx, {
    alvo: p.orgId,
    chave: "limite_mensal_override",
    de: org.limite,
    para: p.limite,
    por: p.por,
  });
}

export async function definirLimiteOrg(
  db: Db,
  p: { orgId: string; limite: number | null; por: string },
): Promise<void> {
  await db.transaction((tx) => aplicarLimiteOrg(tx, p));
}
