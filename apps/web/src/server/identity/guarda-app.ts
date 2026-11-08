import type { Locale } from "../../i18n/routing";
import { usuarioAutenticadoSemOrganizacao } from "../deps";
import { exigirSessao } from "./guarda";
import { resolverSessaoDaRequisicao } from "./sessao-request";
import type { Sessao } from "./session";

/** Guarda da área logada com as dependências reais (sessão do Supabase + detecção de exclusão interrompida). */
export function exigirSessaoApp(locale: Locale, caminhoAtual: string): Promise<Sessao> {
  return exigirSessao(resolverSessaoDaRequisicao, locale, caminhoAtual, undefined, usuarioAutenticadoSemOrganizacao);
}
