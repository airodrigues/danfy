import { describe, expect, it } from "vitest";
import { caminhoPdf, criarStorageSupabase, type ClienteStorage } from "../../src/server/storage";

/** Cliente falso: listagem por pasta (arquivos têm `id`, pastas não), paginada por limit/offset. */
function clienteFalso(chaves: string[]) {
  const objetos = new Set(chaves);
  const client: ClienteStorage = {
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        createSignedUrl: async () => ({ data: null, error: null }),
        remove: async (paths) => {
          for (const p of paths) objetos.delete(p);
          return { error: null };
        },
        list: async (prefixo, opts) => {
          const base = `${prefixo}/`;
          const filhos = new Map<string, boolean>();
          for (const k of [...objetos].sort()) {
            if (!k.startsWith(base)) continue;
            const resto = k.slice(base.length);
            const [nome] = resto.split("/");
            filhos.set(nome!, resto.includes("/"));
          }
          const todos = [...filhos].map(([name, pasta]) => ({ name, id: pasta ? null : "x" }));
          const off = opts?.offset ?? 0;
          return { data: todos.slice(off, off + (opts?.limit ?? 100)), error: null };
        },
      }),
    },
  };
  return { client, objetos };
}

describe("storage", () => {
  it("caminhoPdf usa ano/mês de Brasília", () => {
    expect(caminhoPdf("org", "id", new Date("2026-12-01T01:00:00Z"))).toBe("org/2026/11/id.pdf");
  });

  it("removerPrefixo pagina e desce nas subpastas até remover tudo", async () => {
    const org = "org-1";
    const chaves: string[] = [];
    for (let i = 0; i < 7; i++) chaves.push(`${org}/2026/11/r${i}.pdf`);
    for (let i = 0; i < 3; i++) chaves.push(`${org}/2026/10/r${i}.pdf`);
    chaves.push("outra-org/2026/11/keep.pdf");
    const { client, objetos } = clienteFalso(chaves);
    await criarStorageSupabase(client, 3).removerPrefixo(`${org}/`);
    expect([...objetos]).toEqual(["outra-org/2026/11/keep.pdf"]);
  });
});
