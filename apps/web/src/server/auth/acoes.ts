"use server";

import { redirect } from "next/navigation";
import { routing } from "../../i18n/routing";
import { encerrarSessao, obterDepsAuth } from "../deps";
import {
  cadastrarUsuario,
  definirNovaSenha,
  recuperarSenha,
  type EntradaAuth,
  type ResultadoAuth,
} from "./fluxos";

// Server Actions. O Turnstile segue como captchaToken e é validado pelo Supabase Auth.

export async function cadastrar(entrada: EntradaAuth): Promise<ResultadoAuth> {
  try {
    return await cadastrarUsuario(entrada, await obterDepsAuth());
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

export async function recuperar(entrada: EntradaAuth): Promise<ResultadoAuth> {
  try {
    return await recuperarSenha(entrada, await obterDepsAuth());
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

export async function novaSenha(entrada: { senha: string }): Promise<ResultadoAuth> {
  try {
    return await definirNovaSenha(entrada, await obterDepsAuth());
  } catch {
    return { ok: false, erro: "GENERICO" };
  }
}

/** Sair da área logada: encerra a sessão e volta para a home do idioma. */
export async function sair(locale: string): Promise<void> {
  try {
    await encerrarSessao();
  } catch {
    // Mesmo se o Auth falhar, a pessoa volta para a home; os cookies expiram sozinhos.
  }
  const destino = (routing.locales as readonly string[]).includes(locale) ? locale : routing.defaultLocale;
  redirect(`/${destino}`);
}
