import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import { ErroApp } from "../../src/server/erros-app";
import { alterarSetting, alterarSettings, definirLimiteOrg, lerEmailAviso, lerSettings, limparCacheSettings } from "../../src/server/settings";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

let t: BancoDeTeste;
const U = "44444444-4444-4444-8444-444444444444";
let org: string;

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.db.execute(sql`insert into auth.users (id, email) values (${U}, 'u@exemplo.com')`);
  org = (await t.db.select().from(s.organizations))[0]!.id;
});
afterAll(async () => {
  await t.fechar();
});

describe("settings", () => {
  it("lê os padrões", async () => {
    limparCacheSettings();
    expect(await lerSettings(t.comoServico())).toEqual({
      anon_limite_diario: 10,
      gratis_limite_mensal: 100,
      retencao_dias: 90,
      xml_tamanho_max: 1048576,
      api_rajada_por_minuto: 60,
      contato_email: "contato@danfy.app.br",
      aviso_email: "",
    });
  });

  it("alterarSetting grava auditoria, invalida o cache e respeita o TTL de 60 s", async () => {
    limparCacheSettings();
    const svc = t.comoServico();
    const t0 = 1_000_000;
    expect((await lerSettings(svc, t0)).gratis_limite_mensal).toBe(100);
    await alterarSetting(svc, { chave: "gratis_limite_mensal", valor: 250, por: U });
    expect((await lerSettings(svc, t0 + 1)).gratis_limite_mensal).toBe(250);
    const a = await t.db.select().from(s.settingsAudit);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      alvo: "global",
      chave: "gratis_limite_mensal",
      valorDe: 100,
      valorPara: 250,
      alteradoPor: U,
    });
    // mudança "externa" só aparece após 60 s
    await t.db.execute(sql`update settings set valor = '300'::jsonb where chave = 'gratis_limite_mensal'`);
    expect((await lerSettings(svc, t0 + 59_000)).gratis_limite_mensal).toBe(250);
    expect((await lerSettings(svc, t0 + 61_000)).gratis_limite_mensal).toBe(300);
  });

  it("fora da faixa: ErroApp VALIDACAO sem auditoria", async () => {
    const antes = (await t.db.select().from(s.settingsAudit)).length;
    const svc = t.comoServico();
    await expect(alterarSetting(svc, { chave: "retencao_dias", valor: 0, por: U })).rejects.toMatchObject({
      codigo: "VALIDACAO",
      campo: "retencao_dias",
    });
    await expect(alterarSetting(svc, { chave: "retencao_dias", valor: 1.5, por: U })).rejects.toBeInstanceOf(ErroApp);
    await expect(alterarSetting(svc, { chave: "xml_tamanho_max", valor: 4_194_305, por: U })).rejects.toBeInstanceOf(
      ErroApp,
    );
    expect((await t.db.select().from(s.settingsAudit)).length).toBe(antes);
  });

  it("definirLimiteOrg define, remove com null e audita", async () => {
    const svc = t.comoServico();
    await definirLimiteOrg(svc, { orgId: org, limite: 500, por: U });
    expect((await t.db.select().from(s.organizations))[0]!.limiteMensalOverride).toBe(500);
    await definirLimiteOrg(svc, { orgId: org, limite: null, por: U });
    expect((await t.db.select().from(s.organizations))[0]!.limiteMensalOverride).toBeNull();
    const a = (await t.db.select().from(s.settingsAudit)).filter((x) => x.alvo === org);
    expect(a).toHaveLength(2);
    expect(a[0]).toMatchObject({ chave: "limite_mensal_override", valorDe: null, valorPara: 500 });
    expect(a[1]).toMatchObject({ chave: "limite_mensal_override", valorDe: 500, valorPara: null });
  });

  it("limite de organização inválido ou organização inexistente", async () => {
    const svc = t.comoServico();
    await expect(definirLimiteOrg(svc, { orgId: org, limite: -1, por: U })).rejects.toMatchObject({
      codigo: "VALIDACAO",
    });
    await expect(
      definirLimiteOrg(svc, { orgId: "99999999-9999-4999-8999-999999999999", limite: 5, por: U }),
    ).rejects.toMatchObject({ codigo: "VALIDACAO" });
  });

  describe("e-mails", () => {
    it("grava com trim, audita de/para como texto e padrões voltam do cache invalidado", async () => {
      limparCacheSettings();
      const svc = t.comoServico();
      await alterarSetting(svc, { chave: "contato_email", valor: "  ajuda@exemplo.com ", por: U });
      expect((await lerSettings(svc)).contato_email).toBe("ajuda@exemplo.com");
      const a = (await t.db.select().from(s.settingsAudit)).filter((x) => x.chave === "contato_email");
      expect(a).toHaveLength(1);
      expect(a[0]).toMatchObject({ valorDe: "contato@danfy.app.br", valorPara: "ajuda@exemplo.com", alteradoPor: U });
    });

    it("aviso_email aceita vazio; contato_email não", async () => {
      const svc = t.comoServico();
      await alterarSettings(svc, { aviso_email: "avisos@exemplo.com" }, U);
      await alterarSettings(svc, { aviso_email: "   " }, U);
      expect((await lerSettings(svc)).aviso_email).toBe("");
      await expect(alterarSettings(svc, { contato_email: "  " }, U)).rejects.toMatchObject({
        codigo: "VALIDACAO",
        campo: "contato_email",
      });
    });

    it.each(["sem-arroba", "a@b", "a b@exemplo.com", "@exemplo.com", "a@@exemplo.com", "a@exemplo..com", `${"x".repeat(250)}@e.com`, "x$'@exemplo.com", "a!b@exemplo.com", "a`b@exemplo.com"])(
      "e-mail inválido %s é VALIDACAO sem gravar nada",
      async (v) => {
        const antes = (await t.db.select().from(s.settingsAudit)).length;
        await expect(
          alterarSettings(t.comoServico(), { retencao_dias: 45, contato_email: v }, U),
        ).rejects.toMatchObject({ codigo: "VALIDACAO", campo: "contato_email" });
        expect((await t.db.select().from(s.settingsAudit)).length).toBe(antes);
      },
    );

    it("tipo errado: número em e-mail e texto em número", async () => {
      const svc = t.comoServico();
      await expect(alterarSettings(svc, { contato_email: 5 }, U)).rejects.toMatchObject({ codigo: "VALIDACAO" });
      await expect(alterarSettings(svc, { retencao_dias: "30" }, U)).rejects.toMatchObject({ codigo: "VALIDACAO" });
    });

    it("lerEmailAviso: vazio cai no valor de ambiente; preenchido tem prioridade", async () => {
      limparCacheSettings();
      const svc = t.comoServico();
      await alterarSettings(svc, { aviso_email: "" }, U);
      expect(await lerEmailAviso(svc, "env@exemplo.com")).toBe("env@exemplo.com");
      expect(await lerEmailAviso(svc, "")).toBe("");
      await alterarSettings(svc, { aviso_email: "tela@exemplo.com" }, U);
      expect(await lerEmailAviso(svc, "env@exemplo.com")).toBe("tela@exemplo.com");
      await alterarSettings(svc, { aviso_email: "" }, U);
    });

    it("valor de e-mail corrompido no banco cai no padrão", async () => {
      limparCacheSettings();
      await t.db.execute(sql`update settings set valor = '"lixo"'::jsonb where chave = 'contato_email'`);
      expect((await lerSettings(t.comoServico())).contato_email).toBe("contato@danfy.app.br");
    });
  });

  describe("alterarSettings (lote)", () => {
    const contar = async () => (await t.db.select().from(s.settingsAudit)).length;

    it.each(["constructor", "toString", "__proto__", "hasOwnProperty", "inexistente"])(
      "chave herdada ou desconhecida %s é VALIDACAO e nada é gravado",
      async (chave) => {
        const antes = await contar();
        await expect(alterarSettings(t.comoServico(), { [chave]: 1 }, U)).rejects.toMatchObject({
          codigo: "VALIDACAO",
        });
        await expect(
          alterarSetting(t.comoServico(), { chave: chave as never, valor: 1, por: U }),
        ).rejects.toMatchObject({ codigo: "VALIDACAO" });
        expect(await contar()).toBe(antes);
      },
    );

    it.each([null, [], [1], "x", 5, undefined])("valores que não é objeto simples (%j) é VALIDACAO", async (v) => {
      await expect(alterarSettings(t.comoServico(), v as never, U)).rejects.toMatchObject({ codigo: "VALIDACAO" });
    });

    it("tudo ou nada: falha na segunda chave não aplica a primeira", async () => {
      limparCacheSettings();
      const antes = await contar();
      await expect(
        alterarSettings(t.comoServico(), { retencao_dias: 45, xml_tamanho_max: 1 }, U),
      ).rejects.toMatchObject({ codigo: "VALIDACAO", campo: "xml_tamanho_max" });
      expect(await contar()).toBe(antes);
      expect((await lerSettings(t.comoServico())).retencao_dias).toBe(90);
    });

    it("falha de banco na segunda chave desfaz a primeira (transação única)", async () => {
      limparCacheSettings();
      const antes = await contar();
      // `por` não é UUID: a auditoria da primeira chave falha dentro da transação e tudo é desfeito.
      await expect(
        alterarSettings(t.comoServico(), { retencao_dias: 45, anon_limite_diario: 5 }, "não-é-uuid"),
      ).rejects.toThrow();
      expect(await contar()).toBe(antes);
      expect((await lerSettings(t.comoServico())).retencao_dias).toBe(90);
    });

    it("aplica várias chaves numa transação com uma auditoria por chave", async () => {
      limparCacheSettings();
      const antes = await contar();
      await alterarSettings(t.comoServico(), { retencao_dias: 45, anon_limite_diario: 5 }, U);
      expect(await contar()).toBe(antes + 2);
      expect(await lerSettings(t.comoServico())).toMatchObject({ retencao_dias: 45, anon_limite_diario: 5 });
    });
  });
});
