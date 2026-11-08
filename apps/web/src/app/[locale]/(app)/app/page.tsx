import { eq } from "drizzle-orm";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "../../../../i18n/routing";
import { comoUsuarioReal } from "../../../../server/db/como-usuario";
import { organizations } from "../../../../server/db/schema";
import { obterDb, obterResolverSessao } from "../../../../server/deps";
import { exigirSessao } from "../../../../server/identity/guarda";
import { usoDoMes } from "../../../../server/quota";
import { listarRenders } from "../../../../server/renders/queries";
import { lerSettings } from "../../../../server/settings";
import { carregarDetalhe } from "./_historico/acoes";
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
  const filtros = lerFiltros(await searchParams);
  const agora = new Date();
  const db = obterDb();

  const [{ lista, canhotoPadrao }, uso, cfg] = await Promise.all([
    // Leituras do usuário, com RLS (papel authenticated + sub do JWT).
    comoUsuarioReal(db, sessao.userId, async (udb) => {
      const lista = await listarRenders(
        udb,
        {
          periodo: filtros.periodo,
          ...(filtros.status ? { status: filtros.status } : {}),
          ...(filtros.canal ? { canal: filtros.canal } : {}),
          ...(filtros.q ? { busca: filtros.q } : {}),
          ...(filtros.cursor ? { cursor: filtros.cursor } : {}),
          orgId: sessao.orgId,
        },
        agora,
      );
      const [org] = await udb
        .select({ canhoto: organizations.canhotoPadrao })
        .from(organizations)
        .where(eq(organizations.id, sessao.orgId));
      return { lista, canhotoPadrao: org?.canhoto ?? false };
    }),
    // Cota e settings são do servidor (sem política de leitura para authenticated), sempre por orgId da sessão.
    usoDoMes(db, sessao.orgId, agora),
    lerSettings(db),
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
      />
    </>
  );
}
