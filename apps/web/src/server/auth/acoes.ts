"use server";

import { obterDepsAuth } from "../deps";
import { cadastrarUsuario, recuperarSenha, type EntradaAuth, type ResultadoAuth } from "./fluxos";

// Server Actions: o Turnstile é validado aqui, no servidor, antes de qualquer chamada ao Supabase.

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
