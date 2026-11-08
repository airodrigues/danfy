import type { Locale } from "../../i18n/routing";
import { obterResolverSessao } from "../deps";
import { exigirAdmin } from "./guarda-admin";
import type { Sessao } from "./session";

/** Guarda de admin com as dependências reais. Chamar no layout, nas páginas e em toda Server Action. */
export function exigirAdminApp(locale: Locale, opcoes?: { permitirAal1?: boolean }): Promise<Sessao> {
  return exigirAdmin(obterResolverSessao(), locale, undefined, undefined, opcoes);
}
