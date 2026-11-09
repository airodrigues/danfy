"use server";

import { redirect } from "next/navigation";
import { atualizarPerfil, concluirExclusao, excluirConta, exigirOwner } from "../../../../../server/account";
import { definirNovaSenha, type ErroAuth } from "../../../../../server/auth/fluxos";
import {
  encerrarSessao,
  obterAuthAdmin,
  obterDb,
  obterDepsAuth,
  obterResolverSessao,
  obterStorage,
  obterUsuarioAuth,
  temIdentidadeDeEmail,
} from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { routing } from "../../../../../i18n/routing";

export type ResultadoPerfil = { ok: true } | { ok: false; codigo: "VALIDACAO" | "PROIBIDO" | "ERRO"; campo?: string };
export type ResultadoSenha = { ok: true } | { ok: false; erro: ErroAuth | "PROIBIDO" };
export type ResultadoExclusao = { ok: false; codigo: "CONFIRMACAO_INVALIDA" | "PROIBIDO" | "ERRO" };

const localeValido = (l: string) => (routing.locales as readonly string[]).includes(l);

/** Salva nome e idioma; se o idioma mudou em relação ao da página, volta ao perfil no novo idioma. */
export async function salvarPerfil(
  localeAtual: string,
  entrada: { nome: string; idioma: string },
): Promise<ResultadoPerfil> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, codigo: "PROIBIDO" };
  try {
    await atualizarPerfil(obterDb(), { userId: sessao.userId, nome: entrada.nome, idioma: entrada.idioma });
  } catch (e) {
    if (e instanceof ErroApp && e.codigo === "VALIDACAO") {
      return { ok: false, codigo: "VALIDACAO", ...(e.campo ? { campo: e.campo } : {}) };
    }
    return { ok: false, codigo: "ERRO" };
  }
  if (localeValido(entrada.idioma) && entrada.idioma !== localeAtual) redirect(`/${entrada.idioma}/app/perfil`);
  return { ok: true };
}

/** Só para identidades de e-mail; o mínimo de caracteres da senha (DANFY_SENHA_MIN) é imposto por `definirNovaSenha`. */
export async function alterarSenha(entrada: { senha: string }): Promise<ResultadoSenha> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, erro: "PROIBIDO" };
  try {
    if (!(await temIdentidadeDeEmail())) return { ok: false, erro: "PROIBIDO" };
    return await definirNovaSenha({ senha: entrada.senha }, await obterDepsAuth());
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

/**
 * Exclusão de conta (LGPD). Em sucesso encerra a sessão e redireciona para a home (não retorna).
 * Sem sessão de app mas com usuário no Auth sem vínculo (exclusão interrompida), conclui só o que falta
 * (perfil + usuário do Auth), ainda exigindo o e-mail digitado igual ao do usuário autenticado.
 */
export async function excluirMinhaConta(localeAtual: string, confirmacaoEmail: string): Promise<ResultadoExclusao> {
  const confirmacao = typeof confirmacaoEmail === "string" ? confirmacaoEmail : "";
  const sessao = await obterResolverSessao()();
  try {
    const db = obterDb();
    if (sessao) {
      await exigirOwner(db, { orgId: sessao.orgId, userId: sessao.userId });
      await excluirConta(
        { db, storage: obterStorage(), authAdmin: obterAuthAdmin() },
        { userId: sessao.userId, orgId: sessao.orgId, confirmacaoEmail: confirmacao, emailDaSessao: sessao.email },
      );
    } else {
      const usuario = await obterUsuarioAuth();
      if (!usuario) return { ok: false, codigo: "PROIBIDO" };
      await concluirExclusao(
        { db, authAdmin: obterAuthAdmin() },
        { userId: usuario.id, confirmacaoEmail: confirmacao, emailDoUsuario: usuario.email },
      );
    }
  } catch (e) {
    if (e instanceof ErroApp && (e.codigo === "CONFIRMACAO_INVALIDA" || e.codigo === "PROIBIDO")) {
      return { ok: false, codigo: e.codigo };
    }
    return { ok: false, codigo: "ERRO" };
  }
  try {
    await encerrarSessao();
  } catch {
    // O usuário já não existe no Auth; os cookies expiram sozinhos.
  }
  redirect(`/${localeValido(localeAtual) ? localeAtual : routing.defaultLocale}`);
}
