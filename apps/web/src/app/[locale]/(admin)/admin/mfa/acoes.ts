"use server";

import { hasLocale } from "next-intl";
import { routing } from "../../../../../i18n/routing";
import { obterSupabaseMfa } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { cadastrarTotp, verificarTotp } from "../../../../../server/identity/mfa";

export type ResultadoCadastro = { ok: true; fatorId: string; qr: string; segredo: string } | { ok: false };

// Admin (mesmo com aal1: é aqui que o segundo fator nasce), repetido em cada ação.
const guarda = (locale: string) =>
  exigirAdminApp(hasLocale(routing.locales, locale) ? locale : routing.defaultLocale, { permitirAal1: true });

export async function iniciarCadastroMfa(locale: string): Promise<ResultadoCadastro> {
  await guarda(locale);
  try {
    return { ok: true, ...(await cadastrarTotp(await obterSupabaseMfa())) };
  } catch {
    return { ok: false };
  }
}

export async function verificarMfa(locale: string, fatorId: string, codigo: string): Promise<{ ok: boolean }> {
  await guarda(locale);
  try {
    return { ok: await verificarTotp(await obterSupabaseMfa(), String(fatorId), String(codigo)) };
  } catch {
    return { ok: false };
  }
}
