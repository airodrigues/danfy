import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lerHistoricoDoUsuario } from "../../src/app/[locale]/(app)/app/_historico/dados";
import { lerFiltros } from "../../src/app/[locale]/(app)/app/_historico/filtros-url";
import * as s from "../../src/server/db/schema";
import { codificarCursor } from "../../src/server/renders/queries";
import { criarBancoDeTeste, type BancoDeTeste } from "../db/pglite";

const A = "11111111-1111-4111-8111-111111111111";
let t: BancoDeTeste;
let orgA: string;

beforeAll(async () => {
  t = await criarBancoDeTeste();
  await t.comoAuthAdmin().execute(sql`insert into auth.users (id, email) values (${A}, 'a@exemplo.com')`);
  orgA = (await t.db.select().from(s.memberships))[0]!.orgId;
  const agora = Date.now();
  await t.db.insert(s.renders).values(
    Array.from({ length: 3 }, (_, i) => ({
      orgId: orgA,
      canal: "web" as const,
      status: "sucesso" as const,
      xmlSha256: "x".repeat(64),
      layoutVersao: "1",
      motorVersao: "1",
      duracaoMs: 1,
      numero: String(i + 1),
      criadoEm: new Date(agora - (i + 1) * 60_000),
      expiraEm: new Date(agora + 86_400_000),
    })),
  );
});
afterAll(() => t.fechar());

const sessao = () => ({ userId: A, orgId: orgA });

describe("página do histórico com URL hostil", () => {
  it("cursor forjado ou impossível mostra a primeira página, sem lançar e sem cursor", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    for (const cursor of ["lixo", codificarCursor("2026-13-45 99:99:99+00", id), codificarCursor("2026-02-31 10:00:00+00", id)]) {
      const r = await lerHistoricoDoUsuario(t.db, sessao(), lerFiltros({ cursor }), new Date());
      expect(r.lista.itens.map((l) => l.numero)).toEqual(["1", "2", "3"]);
      expect(r.filtros.cursor).toBeUndefined();
    }
  });

  it("?de=2026-02-31 cai no período padrão e a página renderiza a primeira página", async () => {
    const filtros = lerFiltros({ de: "2026-02-31", ate: "2026-03-10" });
    expect(filtros.periodo).toBe("30d");
    const r = await lerHistoricoDoUsuario(t.db, sessao(), filtros, new Date());
    expect(r.lista.itens).toHaveLength(3);
  });

});
