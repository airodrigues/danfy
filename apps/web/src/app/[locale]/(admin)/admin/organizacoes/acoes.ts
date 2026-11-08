"use server";

import { revalidatePath } from "next/cache";
import { hasLocale } from "next-intl";
import { routing } from "../../../../../i18n/routing";
import { aplicarLimiteEspecial } from "../../../../../server/admin/organizacoes";
import { resultadoDeErro, type ResultadoAdmin } from "../../../../../server/admin/resultado";
import { obterDb } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";

export type { ResultadoAdmin };

/** Define (número) ou remove (null) o limite especial. Guarda estrita antes de qualquer acesso ao banco. */
export async function salvarLimiteOrg(locale: string, orgId: string, limite: number | null): Promise<ResultadoAdmin> {
  const loc = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const sessao = await exigirAdminApp(loc);
  try {
    if (typeof orgId !== "string" || (limite !== null && typeof limite !== "number")) {
      throw new ErroApp("VALIDACAO", "limite");
    }
    await aplicarLimiteEspecial(obterDb(), sessao, { orgId, limite });
    revalidatePath(`/${loc}/admin/organizacoes`);
    return { ok: true };
  } catch (e) {
    return resultadoDeErro(e);
  }
}
