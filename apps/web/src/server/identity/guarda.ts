import { redirect as redirectNext } from "next/navigation";
import type { Locale } from "../../i18n/routing";
import { proximoSeguro } from "../auth/proximo";
import type { ResolverSessao, Sessao } from "./session";

const ENTRAR: Record<Locale, string> = { pt: "entrar", en: "sign-in" };
// Caminho fixo nos dois idiomas (página de serviço, fora da área logada).
const CONCLUIR = "concluir-exclusao";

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
  /** Há usuário autenticado sem organização (exclusão de conta interrompida)? */
  usuarioSemOrganizacao: () => Promise<boolean> = async () => false,
): Promise<Sessao> {
  const sessao = await resolver();
  if (sessao) return sessao;
  // Exclusão interrompida: quem entra no Auth sem vínculo conclui a exclusão em vez de rodar em círculos.
  if (await usuarioSemOrganizacao()) return redirect(`/${locale}/${CONCLUIR}`);
  // proximoSeguro só aceita caminhos do próprio site; o resto volta ao destino padrão da área logada.
  const next = proximoSeguro(caminhoAtual) === caminhoAtual ? caminhoAtual : `/${locale}/app`;
  return redirect(`/${locale}/${ENTRAR[locale]}?next=${encodeURIComponent(next)}`);
}
