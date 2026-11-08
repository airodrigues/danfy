import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "../../../../i18n/routing";
import { obterDb, obterResolverSessao } from "../../../../server/deps";
import { exigirSessao } from "../../../../server/identity/guarda";
import { usoDoMes } from "../../../../server/quota";
import { pedidoAberto } from "../../../../server/quota-requests";
import { lerSettings } from "../../../../server/settings";
import { enviarPedidoLimite } from "./acoes";
import { carregarDetalhe } from "./_historico/acoes";
import { lerHistoricoDoUsuario } from "./_historico/dados";
import { lerFiltros } from "./_historico/filtros-url";
import { Historico } from "./_historico/Historico";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("Historico");

  // O layout não roda de novo em navegações suaves: a página resolve a sessão sozinha.
  const caminho = (await headers()).get("x-danfy-caminho") ?? `/${locale}/app`;
  const sessao = await exigirSessao(obterResolverSessao(), locale, caminho);
  const filtrosUrl = lerFiltros(await searchParams);
  const agora = new Date();
  const db = obterDb();

  const [{ lista, canhotoPadrao, filtros }, uso, cfg, pedido] = await Promise.all([
    // Leituras do usuário, com RLS (papel authenticated + sub do JWT).
    lerHistoricoDoUsuario(db, sessao, filtrosUrl, agora),
    // Cota e settings são do servidor (sem política de leitura para authenticated), sempre por orgId da sessão.
    usoDoMes(db, sessao.orgId, agora),
    lerSettings(db),
    pedidoAberto(db, sessao.orgId),
  ]);

  return (
    <>
      <h1 style={{ position: "absolute", clip: "rect(0 0 0 0)", width: 1, height: 1, overflow: "hidden" }}>
        {t("titulo")}
      </h1>
      <Historico
        itens={lista.itens}
        proximoCursor={lista.proximoCursor}
        filtros={filtros}
        canhotoPadrao={canhotoPadrao}
        maxBytes={cfg.xml_tamanho_max}
        uso={uso}
        carregarDetalhe={carregarDetalhe}
        pedidoAbertoEm={pedido?.criadoEm ?? null}
        enviarPedido={enviarPedidoLimite}
      />
    </>
  );
}
