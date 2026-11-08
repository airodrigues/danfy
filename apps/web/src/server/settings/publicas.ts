import { obterDb } from "../deps";
import { log } from "../log";
import { lerSettings, PADROES, type Settings } from "./index";

const LIMITE_MS = 2000;

/**
 * Valores exibidos nas páginas públicas. Sem banco (build, desenvolvimento sem contas) ou com o banco
 * lento/fora do ar, a página continua renderizando com os valores padrão.
 */
export async function lerSettingsPublicas(): Promise<Settings> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lerSettings(obterDb()),
      new Promise<never>((_, rejeitar) => {
        timer = setTimeout(() => rejeitar(new Error("tempo esgotado")), LIMITE_MS);
      }),
    ]);
  } catch {
    // Visível em produção, sem conteúdo do erro (pode conter dados de conexão).
    log.erro("settings_fallback", { codigo: "ERRO_INTERNO", motivo: "SETTINGS_FALLBACK" });
    return { ...PADROES };
  } finally {
    clearTimeout(timer);
  }
}
