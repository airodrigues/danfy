/** Tira consulta (?...) e fragmento (#...) de uma URL antes de ela sair para o analytics. */
export function semConsulta(url: string): string {
  return url.split(/[?#]/)[0]!;
}

/** `beforeSend` do Vercel Analytics: a busca do histórico leva CNPJ em `q=`, então a URL sai sem consulta. */
export function limparEventoAnalytics<T extends { url: string }>(evento: T): T {
  return { ...evento, url: semConsulta(evento.url) };
}
