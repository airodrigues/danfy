"use server";

import { atualizarOrganizacao, exigirOwner } from "../../../../../server/account";
import { obterDb, obterResolverSessao } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";

export type ResultadoConfig = { ok: true } | { ok: false; codigo: "VALIDACAO" | "PROIBIDO" | "ERRO"; campo?: string };

export async function salvarConfiguracoes(entrada: {
  nome: string;
  canhotoPadrao: boolean;
  idiomaPadrao: string;
}): Promise<ResultadoConfig> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, codigo: "PROIBIDO" };
  try {
    const db = obterDb();
    await exigirOwner(db, { orgId: sessao.orgId, userId: sessao.userId });
    await atualizarOrganizacao(db, {
      orgId: sessao.orgId,
      nome: entrada.nome,
      canhotoPadrao: entrada.canhotoPadrao === true,
      idiomaPadrao: entrada.idiomaPadrao,
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ErroApp && (e.codigo === "VALIDACAO" || e.codigo === "PROIBIDO")) {
      return { ok: false, codigo: e.codigo, ...(e.campo ? { campo: e.campo } : {}) };
    }
    return { ok: false, codigo: "ERRO" };
  }
}
