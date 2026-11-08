import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "../../../../../i18n/routing";
import { listarPedidos, type StatusPedidoFiltro } from "../../../../../server/admin/organizacoes";
import { obterDb } from "../../../../../server/deps";
import { exigirAdminApp } from "../../../../../server/identity/guarda-admin-app";
import { atenderPedidoAcao, recusarPedidoAcao } from "./acoes";
import { Pedidos } from "./Pedidos";

const STATUS: StatusPedidoFiltro[] = ["aberto", "atendido", "recusado", "todos"];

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
  await exigirAdminApp(locale);
  const bruto = (await searchParams)["status"];
  const status = STATUS.find((x) => x === bruto) ?? "aberto";
  const pedidos = await listarPedidos(obterDb(), status, new Date());
  return (
    <Pedidos
      locale={locale}
      status={status}
      pedidos={pedidos.map((p) => ({ ...p, criadoEm: p.criadoEm.toISOString() }))}
      atender={atenderPedidoAcao.bind(null, locale)}
      recusar={recusarPedidoAcao.bind(null, locale)}
    />
  );
}
