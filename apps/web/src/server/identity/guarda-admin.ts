import { notFound as notFoundNext, redirect as redirectNext } from "next/navigation";
import type { Locale } from "../../i18n/routing";
import type { ResolverSessao, Sessao } from "./session";

/**
 * Guarda da área de administração da plataforma. Não admin (ou sem sessão) vira 404 para não revelar
 * que a área existe; admin sem segundo fator verificado (aal1) vai para a página de MFA.
 *
 * Deve rodar no layout **e** no início de cada Server Action: o layout não reexecuta em navegação
 * suave, e uma Server Action é um endpoint POST chamável diretamente.
 * `notFound`/`redirect` são injetáveis para teste; os padrões do Next lançam.
 */
export async function exigirAdmin(
  resolver: ResolverSessao,
  locale: Locale,
  naoEncontrado: () => never = notFoundNext,
  redirecionar: (destino: string) => never = redirectNext,
  opcoes: { permitirAal1?: boolean } = {},
): Promise<Sessao> {
  const sessao = await resolver();
  if (!sessao || !sessao.isAdmin) return naoEncontrado();
  if (sessao.aal !== "aal2" && !opcoes.permitirAal1) return redirecionar(`/${locale}/admin/mfa`);
  return sessao;
}
