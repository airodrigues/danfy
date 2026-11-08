"use server";

import { revalidatePath } from "next/cache";
import { hasLocale } from "next-intl";
import { routing } from "../../../../../i18n/routing";
import { atenderPedidoAdmin, recusarPedidoAdmin } from "../../../../../server/admin/organizacoes";
import { obterDb } from "../../../../../server/deps";
import { ErroApp } from "../../../../../server/erros-app";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { resultadoDeErro, type ResultadoAdmin } from "../../../../../server/admin/resultado";

export async function atenderPedidoAcao(locale: string, id: string, limite: number): Promise<ResultadoAdmin> {
  const loc = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const sessao = await exigirAdminApp(loc);
  try {
    if (typeof id !== "string" || typeof limite !== "number") throw new ErroApp("VALIDACAO", "limite");
    await atenderPedidoAdmin(obterDb(), sessao, { id, limite });
    revalidatePath(`/${loc}/admin/pedidos`);
    return { ok: true };
  } catch (e) {
    return resultadoDeErro(e);
  }
}

/** O motivo é aceito mas não persistido: o esquema não tem coluna para ele. */
export async function recusarPedidoAcao(locale: string, id: string, motivo?: string): Promise<ResultadoAdmin> {
  const loc = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const sessao = await exigirAdminApp(loc);
  try {
    if (typeof id !== "string") throw new ErroApp("VALIDACAO", "pedido");
    const m = typeof motivo === "string" ? motivo.trim().slice(0, 1000) : "";
    await recusarPedidoAdmin(obterDb(), sessao, { id, ...(m ? { motivo: m } : {}) });
    revalidatePath(`/${loc}/admin/pedidos`);
    return { ok: true };
  } catch (e) {
    return resultadoDeErro(e);
  }
}
