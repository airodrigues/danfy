import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "../../../../ui/public/Card";

// Placeholder: o List Report do histórico chega na Tarefa 16.
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("App");
  return (
    <Card>
      <h1 style={{ margin: 0, fontSize: "1.25rem" }}>{t("nav.historico")}</h1>
    </Card>
  );
}
