CREATE TYPE "public"."canal" AS ENUM('web', 'api');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('owner', 'admin', 'member');--> statement-breakpoint
CREATE TYPE "public"."situacao" AS ENUM('normal', 'cancelada', 'substituida');--> statement-breakpoint
CREATE TYPE "public"."situacao_origem" AS ENUM('evento', 'manual');--> statement-breakpoint
CREATE TYPE "public"."status" AS ENUM('sucesso', 'erro');--> statement-breakpoint
CREATE TYPE "public"."status_pedido" AS ENUM('aberto', 'atendido', 'recusado');--> statement-breakpoint
CREATE TYPE "public"."uso" AS ENUM('web', 'api', 'ambos');--> statement-breakpoint
CREATE TABLE "anon_usage" (
	"ip_hash" text NOT NULL,
	"dia" date NOT NULL,
	"quantidade" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "anon_usage_ip_hash_dia_pk" PRIMARY KEY("ip_hash","dia")
);
--> statement-breakpoint
CREATE TABLE "api_key_rate" (
	"api_key_id" uuid NOT NULL,
	"minuto" timestamp with time zone NOT NULL,
	"quantidade" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "api_key_rate_api_key_id_minuto_pk" PRIMARY KEY("api_key_id","minuto")
);
--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"prefixo" text NOT NULL,
	"hash_sha256" text NOT NULL,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso_em" timestamp with time zone,
	"revogada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"papel" "papel" DEFAULT 'member' NOT NULL,
	CONSTRAINT "memberships_org_id_user_id_pk" PRIMARY KEY("org_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"slug" text NOT NULL,
	"canhoto_padrao" boolean DEFAULT false NOT NULL,
	"idioma_padrao" text DEFAULT 'pt' NOT NULL,
	"limite_mensal_override" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_unique" UNIQUE("slug"),
	CONSTRAINT "organizations_idioma_padrao_check" CHECK ("organizations"."idioma_padrao" in ('pt','en'))
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"nome" text,
	"idioma" text DEFAULT 'pt' NOT NULL,
	"is_platform_admin" boolean DEFAULT false NOT NULL,
	CONSTRAINT "profiles_idioma_check" CHECK ("profiles"."idioma" in ('pt','en'))
);
--> statement-breakpoint
CREATE TABLE "quota_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"volume_mensal_estimado" integer NOT NULL,
	"uso" "uso" NOT NULL,
	"telefone" text,
	"mensagem" text,
	"status" "status_pedido" DEFAULT 'aberto' NOT NULL,
	"limite_aplicado" integer,
	"resolvido_por" uuid,
	"resolvido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quota_requests_mensagem_check" CHECK (char_length("quota_requests"."mensagem") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "renders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" uuid,
	"api_key_id" uuid,
	"canal" "canal" NOT NULL,
	"tipo_doc" text DEFAULT 'danfse' NOT NULL,
	"status" "status" NOT NULL,
	"codigo_erro" text,
	"chave" text,
	"numero" text,
	"competencia" text,
	"prestador_doc" text,
	"prestador_nome" text,
	"tomador_doc" text,
	"tomador_nome" text,
	"valor_liquido" bigint,
	"tp_amb" integer,
	"situacao" "situacao" DEFAULT 'normal' NOT NULL,
	"situacao_origem" "situacao_origem",
	"xml_sha256" text NOT NULL,
	"pdf_path" text,
	"pdf_bytes" integer,
	"layout_versao" text NOT NULL,
	"motor_versao" text NOT NULL,
	"duracao_ms" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" jsonb NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alvo" text NOT NULL,
	"chave" text NOT NULL,
	"valor_de" jsonb,
	"valor_para" jsonb,
	"alterado_por" uuid,
	"alterado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_monthly" (
	"org_id" uuid NOT NULL,
	"periodo" text NOT NULL,
	"quantidade" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_monthly_org_id_periodo_pk" PRIMARY KEY("org_id","periodo"),
	CONSTRAINT "usage_monthly_periodo_check" CHECK ("usage_monthly"."periodo" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "api_key_rate" ADD CONSTRAINT "api_key_rate_api_key_id_api_keys_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."api_keys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quota_requests" ADD CONSTRAINT "quota_requests_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_api_key_id_api_keys_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."api_keys"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_monthly" ADD CONSTRAINT "usage_monthly_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "api_keys_hash_sha256_uq" ON "api_keys" USING btree ("hash_sha256");--> statement-breakpoint
CREATE INDEX "api_keys_org_idx" ON "api_keys" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "memberships_user_idx" ON "memberships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quota_requests_um_aberto_uq" ON "quota_requests" USING btree ("org_id") WHERE "quota_requests"."status" = 'aberto';--> statement-breakpoint
CREATE INDEX "renders_org_criado_idx" ON "renders" USING btree ("org_id","criado_em" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "renders_expira_idx" ON "renders" USING btree ("expira_em");--> statement-breakpoint
CREATE INDEX "renders_org_chave_idx" ON "renders" USING btree ("org_id","chave");