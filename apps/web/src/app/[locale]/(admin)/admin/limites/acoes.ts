"use server";

import { hasLocale } from "next-intl";
import { routing } from "../../../../../i18n/routing";
import { obterDb } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { alterarSetting, FAIXAS, type Settings } from "../../../../../server/settings";

export type ResultadoLimites = { ok: true } | { ok: false; codigo: "VALIDACAO" | "ERRO"; campo?: string };

/** Aplica só as chaves informadas. Valida todas antes de gravar a primeira. */
export async function salvarLimites(locale: string, valores: Partial<Record<string, number>>): Promise<ResultadoLimites> {
  // A Server Action é um POST direto: o layout não protege. Guarda estrita (admin + aal2) aqui.
  const sessao = await exigirAdminApp(hasLocale(routing.locales, locale) ? locale : routing.defaultLocale);
  const pares = Object.entries(valores);
  for (const [chave, valor] of pares) {
    const faixa = FAIXAS[chave as keyof Settings];
    if (!faixa || typeof valor !== "number" || !Number.isInteger(valor) || valor < faixa[0] || valor > faixa[1]) {
      return { ok: false, codigo: "VALIDACAO", campo: chave };
    }
  }
  try {
    const db = obterDb();
    for (const [chave, valor] of pares) {
      await alterarSetting(db, { chave: chave as keyof Settings, valor: valor as number, por: sessao.userId });
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof ErroApp && e.codigo === "VALIDACAO") {
      return { ok: false, codigo: "VALIDACAO", ...(e.campo ? { campo: e.campo } : {}) };
    }
    return { ok: false, codigo: "ERRO" };
  }
}
