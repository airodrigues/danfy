import { obterDb } from "../deps";
import { log } from "../log";
import { lerSettings, PADROES, type Settings, type SettingsPublicas } from "./index";

const LIMITE_MS = 2000;

/**
 * Valores exibidos nas páginas públicas (sem `aviso_email`, que é privado). Sem banco (build, desenvolvimento sem contas) ou com o banco
 * lento/fora do ar, a página continua renderizando com os valores padrão.
 */
function publicas(s: Settings): SettingsPublicas {
  const copia: Partial<Settings> = { ...s };
  delete copia.aviso_email;
  return copia as SettingsPublicas;
}

export async function lerSettingsPublicas(): Promise<SettingsPublicas> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lerSettings(obterDb()).then(publicas),
      new Promise<never>((_, rejeitar) => {
        timer = setTimeout(() => rejeitar(new Error("tempo esgotado")), LIMITE_MS);
      }),
    ]);
  } catch {
    // Visível em produção, sem conteúdo do erro (pode conter dados de conexão).
    log.erro("settings_fallback", { codigo: "ERRO_INTERNO", motivo: "SETTINGS_FALLBACK" });
    return publicas(PADROES);
  } finally {
    clearTimeout(timer);
  }
}
