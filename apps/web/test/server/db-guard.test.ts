import { describe, expect, it } from "vitest";
import { ehProducao, verificarAlvo } from "../../scripts/db-guard";

const URL_DEV = "postgresql://postgres:x@db.devref.supabase.co:5432/postgres";
const URL_PROD = "postgresql://postgres:x@db.prodref.supabase.co:5432/postgres";

describe("ehProducao", () => {
  it("DANFY_ENV=prod marca produção", () => {
    expect(ehProducao({ DANFY_ENV: "prod" }, URL_DEV)).toBe(true);
  });
  it("host que contém DANFY_PROD_DB_REF marca produção", () => {
    expect(ehProducao({ DANFY_PROD_DB_REF: "prodref" }, URL_PROD)).toBe(true);
    expect(ehProducao({ DANFY_PROD_DB_REF: "prodref" }, URL_DEV)).toBe(false);
  });
  it("pooler do Supabase: o ref vem no usuário (postgres.<ref>), não no host", () => {
    const pooler = (ref: string) => `postgresql://postgres.${ref}:x@aws-0-sa-east-1.pooler.supabase.com:6543/postgres`;
    expect(ehProducao({ DANFY_PROD_DB_REF: "prodref" }, pooler("prodref"))).toBe(true);
    expect(ehProducao({ DANFY_PROD_DB_REF: "prodref" }, pooler("devref"))).toBe(false);
  });
  it("sem sinais, não é produção", () => {
    expect(ehProducao({}, URL_DEV)).toBe(false);
    expect(ehProducao({ DANFY_ENV: "dev" }, URL_DEV)).toBe(false);
  });
});

describe("verificarAlvo", () => {
  it("recusa produção sem --prod", () => {
    expect(() => verificarAlvo({ DANFY_ENV: "prod" }, URL_DEV, [])).toThrow(/--prod/);
    expect(() => verificarAlvo({ DANFY_ENV: "prod" }, URL_DEV, [])).not.toThrow(/db:migrate/);
  });
  it("aceita produção com --prod e desenvolvimento sem flag", () => {
    expect(() => verificarAlvo({ DANFY_ENV: "prod" }, URL_DEV, ["--prod"])).not.toThrow();
    expect(() => verificarAlvo({}, URL_DEV, [])).not.toThrow();
  });
  it("recusa --prod quando o ambiente não está marcado como produção", () => {
    expect(() => verificarAlvo({}, URL_DEV, ["--prod"])).toThrow(/DANFY_ENV=prod/);
  });
});
