import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const canalEnum = pgEnum("canal", ["web", "api"]);
export const statusEnum = pgEnum("status", ["sucesso", "erro"]);
export const situacaoEnum = pgEnum("situacao", ["normal", "cancelada", "substituida"]);
export const situacaoOrigemEnum = pgEnum("situacao_origem", ["evento", "manual"]);
export const papelEnum = pgEnum("papel", ["owner", "admin", "member"]);
export const usoEnum = pgEnum("uso", ["web", "api", "ambos"]);
export const statusPedidoEnum = pgEnum("status_pedido", ["aberto", "atendido", "recusado"]);

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    slug: text("slug").notNull().unique(),
    canhotoPadrao: boolean("canhoto_padrao").notNull().default(false),
    idiomaPadrao: text("idioma_padrao").notNull().default("pt"),
    limiteMensalOverride: integer("limite_mensal_override"),
    criadoEm: criadoEm(),
  },
  (t) => [check("organizations_idioma_padrao_check", sql`${t.idiomaPadrao} in ('pt','en')`)],
);

// user_id -> auth.users: a FK é criada à mão na migração 0001 (o esquema auth é do Supabase).
export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id").primaryKey(),
    nome: text("nome"),
    idioma: text("idioma").notNull().default("pt"),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
  },
  (t) => [check("profiles_idioma_check", sql`${t.idioma} in ('pt','en')`)],
);

export const memberships = pgTable(
  "memberships",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    papel: papelEnum("papel").notNull().default("member"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] }), index("memberships_user_idx").on(t.userId)],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    prefixo: text("prefixo").notNull(),
    hashSha256: text("hash_sha256").notNull(),
    criadoPor: uuid("criado_por"),
    criadoEm: criadoEm(),
    ultimoUsoEm: timestamp("ultimo_uso_em", { withTimezone: true }),
    revogadaEm: timestamp("revogada_em", { withTimezone: true }),
  },
  (t) => [uniqueIndex("api_keys_hash_sha256_uq").on(t.hashSha256), index("api_keys_org_idx").on(t.orgId)],
);

export const renders = pgTable(
  "renders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id"),
    apiKeyId: uuid("api_key_id").references(() => apiKeys.id, { onDelete: "set null" }),
    canal: canalEnum("canal").notNull(),
    tipoDoc: text("tipo_doc").notNull().default("danfse"),
    status: statusEnum("status").notNull(),
    codigoErro: text("codigo_erro"),
    chave: text("chave"),
    numero: text("numero"),
    competencia: text("competencia"),
    prestadorDoc: text("prestador_doc"),
    prestadorNome: text("prestador_nome"),
    tomadorDoc: text("tomador_doc"),
    tomadorNome: text("tomador_nome"),
    valorLiquido: bigint("valor_liquido", { mode: "number" }), // centavos
    tpAmb: integer("tp_amb"),
    situacao: situacaoEnum("situacao").notNull().default("normal"),
    situacaoOrigem: situacaoOrigemEnum("situacao_origem"),
    xmlSha256: text("xml_sha256").notNull(),
    pdfPath: text("pdf_path"),
    pdfBytes: integer("pdf_bytes"),
    layoutVersao: text("layout_versao").notNull(),
    motorVersao: text("motor_versao").notNull(),
    duracaoMs: integer("duracao_ms").notNull(),
    // X-Request-Id da geração: só para suporte (não contém dado do XML).
    requestId: text("request_id"),
    criadoEm: criadoEm(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("renders_org_criado_idx").on(t.orgId, t.criadoEm.desc(), t.id),
    index("renders_expira_idx").on(t.expiraEm),
    index("renders_org_chave_idx").on(t.orgId, t.chave),
  ],
);

export const usageMonthly = pgTable(
  "usage_monthly",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    periodo: text("periodo").notNull(), // 'AAAA-MM' em America/Sao_Paulo
    quantidade: integer("quantidade").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.orgId, t.periodo] }),
    check("usage_monthly_periodo_check", sql`${t.periodo} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
);

export const anonUsage = pgTable(
  "anon_usage",
  {
    ipHash: text("ip_hash").notNull(), // HMAC, nunca o IP em claro
    dia: date("dia", { mode: "string" }).notNull(),
    quantidade: integer("quantidade").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.ipHash, t.dia] })],
);

export const settings = pgTable("settings", {
  chave: text("chave").primaryKey(),
  valor: jsonb("valor").notNull(),
  atualizadoPor: uuid("atualizado_por"),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const settingsAudit = pgTable("settings_audit", {
  id: uuid("id").primaryKey().defaultRandom(),
  alvo: text("alvo").notNull(), // 'global' | org_id
  chave: text("chave").notNull(),
  valorDe: jsonb("valor_de"),
  valorPara: jsonb("valor_para"),
  alteradoPor: uuid("alterado_por"),
  alteradoEm: timestamp("alterado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const quotaRequests = pgTable(
  "quota_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    volumeMensalEstimado: integer("volume_mensal_estimado").notNull(),
    uso: usoEnum("uso").notNull(),
    telefone: text("telefone"),
    mensagem: text("mensagem"),
    motivoRecusa: text("motivo_recusa"),
    status: statusPedidoEnum("status").notNull().default("aberto"),
    limiteAplicado: integer("limite_aplicado"),
    resolvidoPor: uuid("resolvido_por"),
    resolvidoEm: timestamp("resolvido_em", { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [
    check("quota_requests_mensagem_check", sql`char_length(${t.mensagem}) <= 1000`),
    uniqueIndex("quota_requests_um_aberto_uq").on(t.orgId).where(sql`${t.status} = 'aberto'`),
  ],
);

export const apiKeyRate = pgTable(
  "api_key_rate",
  {
    apiKeyId: uuid("api_key_id")
      .notNull()
      .references(() => apiKeys.id, { onDelete: "cascade" }),
    minuto: timestamp("minuto", { withTimezone: true }).notNull(),
    quantidade: integer("quantidade").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.apiKeyId, t.minuto] })],
);
