"use server";

import { hasLocale } from "next-intl";
import { routing } from "../../../../../i18n/routing";
import { obterDb } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { alterarSettings } from "../../../../../server/settings";

export type ResultadoLimites = { ok: true } | { ok: false; codigo: "VALIDACAO" | "ERRO"; campo?: string };

/** Aplica só as chaves informadas, tudo ou nada (validação e transação única em `alterarSettings`). */
export async function salvarLimites(locale: string, valores: unknown): Promise<ResultadoLimites> {
  // A Server Action é um POST direto: o layout não protege. Guarda estrita (admin + aal2) aqui.
  const sessao = await exigirAdminApp(hasLocale(routing.locales, locale) ? locale : routing.defaultLocale);
  try {
    await alterarSettings(obterDb(), valores, sessao.userId);
    return { ok: true };
  } catch (e) {
    if (e instanceof ErroApp && e.codigo === "VALIDACAO") {
      return { ok: false, codigo: "VALIDACAO", ...(e.campo ? { campo: e.campo } : {}) };
    }
    return { ok: false, codigo: "ERRO" };
  }
}
