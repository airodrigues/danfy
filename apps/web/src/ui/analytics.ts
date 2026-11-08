import { track } from "@vercel/analytics";

/** Eventos sem dados pessoais: nunca enviar XML, nome de arquivo ou identificadores. */
export function rastrear(evento: string, props?: Record<string, string | number | boolean>): void {
  try {
    track(evento, props);
  } catch {
    // analytics nunca pode quebrar o fluxo do usuário
  }
}
