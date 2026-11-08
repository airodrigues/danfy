import { getTranslations } from "next-intl/server";
import { Esqueleto } from "../../../../ui/app/Esqueleto";

export default async function Loading() {
  const t = await getTranslations("App");
  return <Esqueleto rotulo={t("carregando")} />;
}
