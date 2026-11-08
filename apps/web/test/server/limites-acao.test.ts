import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as s from "../../src/server/db/schema";
import { limparCacheSettings, lerSettings } from "../../src/server/settings";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

const U = "55555555-5555-4555-8555-555555555555";
let t: BancoDeTeste;

vi.mock("../../src/server/identity/guarda-admin-app", () => ({ exigirAdminApp: async () => ({ userId: U }) }));
vi.mock("../../src/server/deps", () => ({ obterDb: () => t.comoServico() }));

import { salvarLimites } from "../../src/app/[locale]/(admin)/admin/limites/acoes";

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${U}, 'adm@exemplo.com')`);
});
afterAll(async () => {
  await t.fechar();
});

describe("salvarLimites (e-mails)", () => {
  it("grava e-mails válidos e audita", async () => {
    limparCacheSettings();
    expect(await salvarLimites("pt", { aviso_email: " avisos@exemplo.com ", contato_email: "oi@exemplo.com" })).toEqual({
      ok: true,
    });
    const cfg = await lerSettings(t.comoServico());
    expect(cfg).toMatchObject({ aviso_email: "avisos@exemplo.com", contato_email: "oi@exemplo.com" });
    expect(await t.db.select().from(s.settingsAudit)).toHaveLength(2);
  });

  it("e-mail inválido volta VALIDACAO com o campo e nada é gravado", async () => {
    const antes = (await t.db.select().from(s.settingsAudit)).length;
    expect(await salvarLimites("pt", { retencao_dias: 30, contato_email: "x" })).toEqual({
      ok: false,
      codigo: "VALIDACAO",
      campo: "contato_email",
    });
    expect(await salvarLimites("pt", { contato_email: "" })).toMatchObject({ ok: false, campo: "contato_email" });
    expect((await t.db.select().from(s.settingsAudit)).length).toBe(antes);
  });
});
