import { redirect as redirectNext } from "next/navigation";
import type { Locale } from "../../i18n/routing";
import { proximoSeguro } from "../auth/proximo";
import type { ResolverSessao, Sessao } from "./session";

const ENTRAR: Record<Locale, string> = { pt: "entrar", en: "sign-in" };

/**
 * Guarda da área logada (roda no servidor, no layout de /app): sem sessão válida, redireciona para a
 * tela de entrada com `next` apontando de volta para onde a pessoa estava.
 * `redirect` é injetável para teste; o padrão é o `redirect` do Next (que lança).
 */
export async function exigirSessao(
  resolver: ResolverSessao,
  locale: Locale,
  caminhoAtual: string,
  redirect: (destino: string) => never = redirectNext,
): Promise<Sessao> {
  const sessao = await resolver();
  if (sessao) return sessao;
  // proximoSeguro só aceita caminhos do próprio site; o resto volta ao destino padrão da área logada.
  const next = proximoSeguro(caminhoAtual) === caminhoAtual ? caminhoAtual : `/${locale}/app`;
  return redirect(`/${locale}/${ENTRAR[locale]}?next=${encodeURIComponent(next)}`);
}
