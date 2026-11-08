import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../../src/server/db/schema";
import type { Sessao } from "../../src/server/identity/session";
import { handlePdfGuardado } from "../../src/server/web/pdf";
import { criarDepsDeTeste, type DepsDeTeste } from "../helpers/deps";

let d: DepsDeTeste;
let idOk: string;
let idExpirado: string;
let idErro: string;
const base = { layoutVersao: "1", motorVersao: "1", duracaoMs: 1, xmlSha256: "a".repeat(64), canal: "web" as const };

const dono = (): Promise<Sessao> =>
  Promise.resolve({ userId: d.userId, orgId: d.orgId, email: "x@y.z", isAdmin: false, aal: "aal1" });
const outro = (): Promise<Sessao> =>
  Promise.resolve({ userId: randomUUID(), orgId: randomUUID(), email: "o@y.z", isAdmin: false, aal: "aal1" });

const chamar = (id: string, resolverSessao: () => Promise<Sessao | null>) =>
  handlePdfGuardado(id, { db: d.db, storage: d.storage, resolverSessao, agora: d.agora });

beforeAll(async () => {
  d = await criarDepsDeTeste();
  const agora = d.agora();
  const mk = async (status: "sucesso" | "erro", expiraEm: Date, pdfPath: string | null) => {
    const id = randomUUID();
    await d.banco.db.insert(s.renders).values({ ...base, id, orgId: d.orgId, status, pdfPath, expiraEm });
    return id;
  };
  const futuro = new Date(agora.getTime() + 86_400_000);
  idOk = await mk("sucesso", futuro, `${d.orgId}/2026/11/a.pdf`);
  idExpirado = await mk("sucesso", new Date(agora.getTime() - 1000), `${d.orgId}/2026/11/b.pdf`);
  idErro = await mk("erro", futuro, null);
  await d.storage.put(`${d.orgId}/2026/11/a.pdf`, new Uint8Array([1]));
  await d.storage.put(`${d.orgId}/2026/11/b.pdf`, new Uint8Array([1]));
});
afterAll(() => d.banco.fechar());

describe("GET /api/web/pdf/[id]", () => {
  it("dono: 302 para URL assinada de 300 s, sem cache", async () => {
    const r = await chamar(idOk, dono);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`memoria://${d.orgId}/2026/11/a.pdf?expira=300`);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("outra org: 404", async () => {
    expect((await chamar(idOk, outro)).status).toBe(404);
  });
  it("sem sessão: 401 NAO_AUTENTICADO", async () => {
    const r = await chamar(idOk, async () => null);
    expect(r.status).toBe(401);
    expect((await r.json()).codigo).toBe("NAO_AUTENTICADO");
  });
  it("expirado, com erro, inexistente ou id malformado: 404", async () => {
    for (const id of [idExpirado, idErro, randomUUID(), "nao-e-uuid"]) {
      expect((await chamar(id, dono)).status, id).toBe(404);
    }
  });
});
