import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { ThemeToggle } from "../../../ui/public/ThemeToggle";
import { parseTheme, THEME_COOKIE } from "../../../ui/tokens";

// Placeholder: a home real é a Tarefa 12.
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  const tt = await getTranslations("Theme");
  const tema = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <main style={{ padding: "var(--dfy-space-6)" }}>
      <h1>{t("title")}</h1>
      <ThemeToggle
        initial={tema}
        label={tt("label")}
        names={{ light: tt("light"), dark: tt("dark"), system: tt("system") }}
      />
    </main>
  );
}
