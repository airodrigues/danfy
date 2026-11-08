import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuarioReal } from "../../src/server/db/como-usuario";
import * as s from "../../src/server/db/schema";
import { codificarCursor, listarRenders, obterRender } from "../../src/server/renders/queries";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const AGORA = new Date("2026-11-08T15:00:00Z");
const MIN = 60_000;

let t: BancoDeTeste;
let orgA: string;
let orgB: string;

type Nova = typeof s.renders.$inferInsert;
const base = (orgId: string, extra: Partial<Nova> = {}): Nova => ({
  orgId,
  canal: "web",
  status: "sucesso",
  xmlSha256: "x".repeat(64),
  layoutVersao: "1",
  motorVersao: "1",
  duracaoMs: 10,
  expiraEm: new Date(AGORA.getTime() + 86_400_000),
  ...extra,
});

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.comoAuthAdmin().execute(sql`insert into auth.users (id, email) values (${A}, 'a@exemplo.com'), (${B}, 'b@exemplo.com')`);
  const ms = await t.db.select().from(s.memberships);
  orgA = ms.find((m) => m.userId === A)!.orgId;
  orgB = ms.find((m) => m.userId === B)!.orgId;

  // 120 linhas da org A: uma por minuto; a cada 10ª é erro; numero = 1..120
  const lote: Nova[] = [];
  for (let i = 1; i <= 120; i++) {
    lote.push(
      base(orgA, {
        criadoEm: new Date(AGORA.getTime() - i * MIN),
        numero: String(i),
        chave: `3550308${String(i).padStart(10, "0")}`,
        status: i % 10 === 0 ? "erro" : "sucesso",
        codigoErro: i % 10 === 0 ? "XML_MALFORMADO" : null,
      }),
    );
  }
  await t.db.insert(s.renders).values(lote);
  // Casos especiais
  await t.db.insert(s.renders).values([
    base(orgA, {
      criadoEm: new Date(AGORA.getTime() - 200 * MIN),
      numero: "777",
      requestId: "req-777",
      prestadorDoc: "12345678000190",
      tomadorDoc: "98765432000110",
      tomadorNome: "Tomador Exemplo",
    }),
    // expirada: nunca aparece
    base(orgA, { criadoEm: new Date(AGORA.getTime() - 5 * MIN), numero: "9999", expiraEm: new Date(AGORA.getTime() - 1000) }),
    // muito antiga: fora do período de 30 dias
    base(orgA, { criadoEm: new Date(AGORA.getTime() - 40 * 86_400_000), numero: "8888" }),
    // canal api
    base(orgA, { criadoEm: new Date(AGORA.getTime() - 300 * MIN), numero: "555", canal: "api" }),
    // outra organização
    base(orgB, { criadoEm: new Date(AGORA.getTime() - MIN), numero: "1234", prestadorDoc: "12345678000190" }),
  ]);
});

afterAll(async () => {
  await t.fechar();
});

const periodo = "30d" as const;

describe("listarRenders (como usuário, com RLS)", () => {
  it("pagina por cursor: 50, 50, 22 sem repetição (a expirada e a antiga ficam de fora)", async () => {
    const db = await t.comoUsuario(A);
    const p1 = await listarRenders(db, { periodo }, AGORA);
    expect(p1.itens).toHaveLength(50);
    expect(p1.proximoCursor).not.toBeNull();
    const p2 = await listarRenders(db, { periodo, cursor: p1.proximoCursor! }, AGORA);
    expect(p2.itens).toHaveLength(50);
    expect(p2.proximoCursor).not.toBeNull();
    const p3 = await listarRenders(db, { periodo, cursor: p2.proximoCursor! }, AGORA);
    // 120 + 777 + 555 = 122; 50 + 50 + 22
    expect(p3.itens).toHaveLength(22);
    expect(p3.proximoCursor).toBeNull();

    const ids = [...p1.itens, ...p2.itens, ...p3.itens].map((l) => l.id);
    expect(new Set(ids).size).toBe(122);
    const datas = [...p1.itens, ...p2.itens, ...p3.itens].map((l) => l.criadoEm.getTime());
    expect([...datas].sort((a, b) => b - a)).toEqual(datas);
  });

  it("respeita `limite` e devolve a primeira linha como a mais recente", async () => {
    const db = await t.comoUsuario(A);
    const r = await listarRenders(db, { periodo, limite: 3 }, AGORA);
    expect(r.itens.map((l) => l.numero)).toEqual(["1", "2", "3"]);
    expect(r.proximoCursor).not.toBeNull();
  });

  it("filtra por status erro e por canal", async () => {
    const db = await t.comoUsuario(A);
    const erros = await listarRenders(db, { periodo, status: "erro", limite: 100 }, AGORA);
    expect(erros.itens).toHaveLength(12);
    expect(erros.itens.every((l) => l.status === "erro" && l.codigoErro === "XML_MALFORMADO")).toBe(true);
    const api = await listarRenders(db, { periodo, canal: "api" }, AGORA);
    expect(api.itens.map((l) => l.numero)).toEqual(["555"]);
  });

  it("filtra por período (7d x 90d) e por intervalo explícito", async () => {
    const db = await t.comoUsuario(A);
    const sete = await listarRenders(db, { periodo: "7d", limite: 200 }, AGORA);
    expect(sete.itens).toHaveLength(122); // tudo de hoje
    const noventa = await listarRenders(db, { periodo: "90d", limite: 200 }, AGORA);
    expect(noventa.itens).toHaveLength(123); // inclui a de 40 dias
    const dia = await listarRenders(db, { periodo: { de: "2026-09-28", ate: "2026-09-30" }, limite: 200 }, AGORA);
    expect(dia.itens.map((l) => l.numero)).toEqual(["8888"]);
  });

  it("busca por número (igual)", async () => {
    const db = await t.comoUsuario(A);
    const r = await listarRenders(db, { periodo, busca: "1234" }, AGORA);
    // a nota 1234 pertence à org B: a org A não a vê
    expect(r.itens).toHaveLength(0);
    const r2 = await listarRenders(db, { periodo, busca: "777" }, AGORA);
    expect(r2.itens.map((l) => l.numero)).toEqual(["777"]);
    const r3 = await listarRenders(db, { periodo, busca: "12" }, AGORA);
    expect(r3.itens.map((l) => l.numero)).toEqual(["12"]); // igual, não prefixo
  });

  it("busca por número como usuário da org dona da nota 1234", async () => {
    const db = await t.comoUsuario(B);
    const r = await listarRenders(db, { periodo, busca: "1234" }, AGORA);
    expect(r.itens.map((l) => l.numero)).toEqual(["1234"]);
  });

  it("busca por CNPJ formatado encontra pelo documento (prestador ou tomador)", async () => {
    const db = await t.comoUsuario(A);
    const prest = await listarRenders(db, { periodo, busca: "12.345.678/0001-90" }, AGORA);
    expect(prest.itens.map((l) => l.numero)).toEqual(["777"]);
    const tom = await listarRenders(db, { periodo, busca: "98.765.432/0001-10" }, AGORA);
    expect(tom.itens.map((l) => l.numero)).toEqual(["777"]);
  });

  it("busca por prefixo da chave", async () => {
    const db = await t.comoUsuario(A);
    const r = await listarRenders(db, { periodo, busca: "35503080000000012" }, AGORA);
    // prefixo de 17 dígitos: 12, 120 (…0012, …0120 não); só a chave …0012? prefixo exato "…00012" abrange 12 apenas
    expect(r.itens.map((l) => l.numero)).toEqual(["12"]);
  });

  it("nunca mostra linhas expiradas nem de outra organização", async () => {
    const db = await t.comoUsuario(A);
    const tudo = await listarRenders(db, { periodo: "90d", limite: 500 }, AGORA);
    const numeros = tudo.itens.map((l) => l.numero);
    expect(numeros).not.toContain("9999");
    expect(numeros).not.toContain("1234");
    // com `orgId` explícito (defesa em profundidade) o resultado é o mesmo
    const comOrg = await listarRenders(db, { periodo: "90d", limite: 500, orgId: orgA }, AGORA);
    expect(comOrg.itens).toHaveLength(tudo.itens.length);
    const outra = await listarRenders(db, { periodo: "90d", limite: 500, orgId: orgB }, AGORA);
    expect(outra.itens).toHaveLength(0);
  });

  it("devolve os campos da linha do histórico", async () => {
    const db = await t.comoUsuario(A);
    const [l] = (await listarRenders(db, { periodo, busca: "777" }, AGORA)).itens;
    expect(l).toMatchObject({
      numero: "777",
      tomadorNome: "Tomador Exemplo",
      canal: "web",
      status: "sucesso",
      codigoErro: null,
      situacao: "normal",
      valorLiquidoCentavos: null,
    });
  });

  it("cursor inválido, forjado ou com data impossível vira erro de validação", async () => {
    const db = await t.comoUsuario(A);
    const id = "00000000-0000-4000-8000-000000000001";
    const forjar = (ts: string) => codificarCursor(ts, id);
    for (const cursor of [
      "%%%",
      forjar("2026-13-45 99:99:99+00"),
      forjar("2026-02-31 10:00:00+00"),
      forjar("2026-11-08 24:00:00+00"),
      forjar("2026-11-08 10:00:00+99"),
      forjar("1999-11-08 10:00:00+00"),
    ]) {
      await expect(listarRenders(db, { periodo, cursor }, AGORA), cursor).rejects.toMatchObject({ codigo: "VALIDACAO" });
    }
  });

  it("intervalo personalizado: datas impossíveis, invertidas ou acima de 366 dias são recusadas", async () => {
    const db = await t.comoUsuario(A);
    for (const periodo of [
      { de: "2026-02-31", ate: "2026-03-10" },
      { de: "2026-03-10", ate: "2026-03-01" },
      { de: "2025-01-01", ate: "2026-01-02" },
    ]) {
      await expect(listarRenders(db, { periodo }, AGORA)).rejects.toMatchObject({ codigo: "VALIDACAO" });
    }
    const ok = await listarRenders(db, { periodo: { de: "2025-11-08", ate: "2026-11-08" }, limite: 5 }, AGORA);
    expect(ok.itens).toHaveLength(5); // exatamente 366 dias corridos
  });
});

describe("obterRender", () => {
  it("devolve o detalhe da própria org e null para outra org, expirada ou inexistente", async () => {
    const dbA = await t.comoUsuario(A);
    const [linha] = (await listarRenders(dbA, { periodo, busca: "777" }, AGORA)).itens;
    const d = await obterRender(dbA, linha!.id, AGORA);
    expect(d).toMatchObject({ id: linha!.id, numero: "777", prestadorDoc: "12345678000190", temPdf: false, requestId: "req-777" });
    const dbB = await t.comoUsuario(B);
    expect(await obterRender(dbB, linha!.id, AGORA)).toBeNull();
    const [exp] = await t.db.select().from(s.renders).where(sql`${s.renders.numero} = '9999'`);
    expect(await obterRender(dbA, exp!.id, AGORA)).toBeNull();
    expect(await obterRender(dbA, "00000000-0000-4000-8000-0000000000ff", AGORA)).toBeNull();
    expect(await obterRender(dbA, "não-é-uuid", AGORA)).toBeNull();
  });
});

describe("comoUsuarioReal (transação com papel authenticated)", () => {
  it("aplica o RLS do usuário informado dentro da transação e volta ao papel original", async () => {
    const dentroA = await comoUsuarioReal(t.db, A, (db) => listarRenders(db, { periodo: "90d", limite: 500 }, AGORA));
    expect(dentroA.itens.map((l) => l.numero)).not.toContain("1234");
    const dentroB = await comoUsuarioReal(t.db, B, (db) => listarRenders(db, { periodo: "90d", limite: 500 }, AGORA));
    expect(dentroB.itens.map((l) => l.numero)).toEqual(["1234"]);
    // fora da transação o papel é o do dono do esquema: vê tudo
    const fora = await listarRenders(t.db, { periodo: "90d", limite: 500 }, AGORA);
    expect(fora.itens.map((l) => l.numero)).toContain("1234");
  });

  it("recusa userId que não seja UUID", async () => {
    await expect(comoUsuarioReal(t.db, "x'; drop table renders;--", async () => 1)).rejects.toThrow();
  });
});
