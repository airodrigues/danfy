import { redirect } from "next/navigation";
import { obterResolverSessao } from "../deps";

/**
 * Telas de entrar/cadastrar: quem já tem sessão válida vai direto para a área logada, em vez de ver o
 * formulário de novo. Falha ao resolver a sessão (rede, configuração) mostra o formulário normalmente.
 */
export async function irParaAppSeLogado(locale: "pt" | "en"): Promise<void> {
  let logado = false;
  try {
    logado = (await obterResolverSessao()()) !== null;
  } catch {
    logado = false;
  }
  if (logado) redirect(`/${locale}/app`);
}
