// Filtro de privacidade do Sentry: nunca sai XML, PDF, cookie, credencial, IP ou consulta da URL.
// Marcadores de documento: declaração XML, tags (com ou sem prefixo de namespace) e assinatura de PDF.
const MARCADOR = /<\?xml|<([\w.-]+:)?(NFSe|infNFSe|evento)|:(NFSe|infNFSe|evento)\b|%PDF-/i;
const REMOVIDO = "[removido]";
const contemMarca = (s: string) => MARCADOR.test(s);
const PROFUNDIDADE_MAX = 8;
const URL_ABSOLUTA = /^(https?:\/\/|\/)\S*$/i;
const semConsulta = (u: string) => u.split(/[?#]/)[0]!;

// Só estes cabeçalhos saem. Todo o resto (cookies, x-forwarded-for, x-real-ip, geo da Vercel,
// cf-connecting-ip, forwarded, set-cookie, x-middleware-request-cookie...) é descartado.
const CABECALHOS_PERMITIDOS = new Set(["user-agent", "accept-language", "content-type", "content-length"]);

/** Percorre o valor e descarta strings com conteúdo de documento. Além da profundidade máxima: descarta (fail closed). */
function limpar(v: unknown, profundidade = 0): unknown {
  if (typeof v === "string") return contemMarca(v) ? undefined : v;
  if (v === null || typeof v !== "object") return v;
  if (profundidade >= PROFUNDIDADE_MAX) return undefined;
  if (Array.isArray(v)) return v.map((x) => limpar(x, profundidade + 1)).filter((x) => x !== undefined);
  const saida: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    const l = limpar(x, profundidade + 1);
    if (l !== undefined) saida[k] = l;
  }
  return saida;
}

const texto = (s: string | undefined) => (s !== undefined && contemMarca(s) ? REMOVIDO : s);

export interface EventoSentryLike {
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  exception?: { values?: { type?: string; value?: string; [k: string]: unknown }[] };
  request?: {
    data?: unknown;
    cookies?: unknown;
    headers?: Record<string, unknown>;
    query_string?: unknown;
    url?: string;
    env?: unknown;
    [k: string]: unknown;
  };
  user?: { ip_address?: string | null; [k: string]: unknown };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  breadcrumbs?: { message?: string; data?: Record<string, unknown>; [k: string]: unknown }[];
  [k: string]: unknown;
}

export function filtrarEventoSentry<T extends EventoSentryLike>(evento: T): T {
  const e: EventoSentryLike = { ...evento };

  if (e.request) {
    const { data: _d, cookies: _c, query_string: _q, env: _env, headers, url, ...resto } = e.request;
    void _d;
    void _c;
    void _q;
    void _env;
    const r: NonNullable<EventoSentryLike["request"]> = { ...resto };
    // A URL fica sem consulta (a busca do histórico leva CNPJ em `q=`) e sem fragmento.
    if (typeof url === "string") r.url = url.split(/[?#]/)[0]!;
    if (headers) {
      r.headers = Object.fromEntries(
        Object.entries(headers).filter(([k]) => CABECALHOS_PERMITIDOS.has(k.toLowerCase())),
      );
    }
    e.request = r;
  }

  if (e.user) {
    const { ip_address: _ip, ...resto } = e.user;
    void _ip;
    e.user = resto;
  }

  if (e.extra) e.extra = (limpar(e.extra) as Record<string, unknown> | undefined) ?? {};
  if (e.contexts) e.contexts = (limpar(e.contexts) as Record<string, unknown> | undefined) ?? {};
  if (e.tags) e.tags = (limpar(e.tags) as Record<string, unknown> | undefined) ?? {};

  if (e.breadcrumbs) {
    e.breadcrumbs = e.breadcrumbs.map((b) => {
      const l = (limpar(b) as NonNullable<EventoSentryLike["breadcrumbs"]>[number] | undefined) ?? {};
      // URLs de navegação/requisição saem sem consulta e sem fragmento (a busca leva CNPJ em `q=`).
      if (typeof l.message === "string" && URL_ABSOLUTA.test(l.message)) l.message = semConsulta(l.message);
      if (l.data) {
        const d = { ...l.data };
        for (const k of ["url", "from", "to"]) if (typeof d[k] === "string") d[k] = semConsulta(d[k]);
        l.data = d;
      }
      return l.message === undefined && b.message !== undefined ? { ...l, message: REMOVIDO } : l;
    });
  }

  if (e.message !== undefined) e.message = texto(e.message);
  if (e.logentry) {
    e.logentry = {
      ...e.logentry,
      message: texto(e.logentry.message),
      ...(e.logentry.params ? { params: e.logentry.params.map((p) => limpar(p) ?? REMOVIDO) } : {}),
    };
  }
  if (e.exception?.values) {
    e.exception = {
      ...e.exception,
      values: e.exception.values.map((v) => (v.value !== undefined ? { ...v, value: texto(v.value) } : v)),
    };
  }
  return e as T;
}
