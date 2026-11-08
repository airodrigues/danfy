import { track } from "@vercel/analytics";

/** Eventos sem dados pessoais: nunca enviar XML, nome de arquivo ou identificadores. */
export type EventoAnalytics = "pdf_gerado" | "conta_criada" | "chave_criada" | "pedido_limite";

export function rastrear(evento: EventoAnalytics, props?: Record<string, string | number | boolean>): void {
  try {
    track(evento, props);
  } catch {
    // analytics nunca pode quebrar o fluxo do usuário
  }
}
