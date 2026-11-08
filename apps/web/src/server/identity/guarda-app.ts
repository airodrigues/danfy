import type { Locale } from "../../i18n/routing";
import { usuarioAutenticadoSemOrganizacao, obterResolverSessao } from "../deps";
import { exigirSessao } from "./guarda";
import type { Sessao } from "./session";

/** Guarda da área logada com as dependências reais (sessão do Supabase + detecção de exclusão interrompida). */
export function exigirSessaoApp(locale: Locale, caminhoAtual: string): Promise<Sessao> {
  return exigirSessao(obterResolverSessao(), locale, caminhoAtual, undefined, usuarioAutenticadoSemOrganizacao);
}
