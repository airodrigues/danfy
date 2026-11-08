"use server";

import { obterDb, obterResolverSessao } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { criarChave, revogarChave } from "../../../../../server/identity/api-keys";

export type ResultadoCriarChave =
  | { ok: true; chave: string }
  | { ok: false; codigo: "VALIDACAO" | "PROIBIDO" | "ERRO" };
export type ResultadoRevogar = { ok: true } | { ok: false; codigo: "PROIBIDO" | "ERRO" };

/**
 * A chave em claro existe só nesta resposta: nada dela é revalidado, registrado ou guardado.
 * A organização vem da sessão (Server Actions são endpoints públicos).
 */
export async function criarChaveApi(nome: string): Promise<ResultadoCriarChave> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, codigo: "PROIBIDO" };
  try {
    const { chave } = await criarChave(obterDb(), {
      orgId: sessao.orgId,
      nome: typeof nome === "string" ? nome : "",
      por: sessao.userId,
    });
    return { ok: true, chave };
  } catch (e) {
    if (e instanceof ErroApp && e.codigo === "VALIDACAO") return { ok: false, codigo: "VALIDACAO" };
    return { ok: false, codigo: "ERRO" };
  }
}

export async function revogarChaveApi(id: string): Promise<ResultadoRevogar> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, codigo: "PROIBIDO" };
  try {
    await revogarChave(obterDb(), { orgId: sessao.orgId, id: String(id) });
    return { ok: true };
  } catch {
    return { ok: false, codigo: "ERRO" };
  }
}
