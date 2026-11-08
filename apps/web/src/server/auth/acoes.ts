"use server";

import { obterDepsAuth } from "../deps";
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
