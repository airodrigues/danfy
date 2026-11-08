// Filtro de privacidade do Sentry: nunca sai XML, PDF, cookie, credencial ou IP.
const MARCAS = ["<NFSe", "<infNFSe", "<evento", "%PDF-"];
const REMOVIDO = "[removido]";
const contemMarca = (s: string) => MARCAS.some((m) => s.includes(m));

/** Percorre o valor e descarta strings com conteúdo de documento. Objetos/arrays são copiados. */
function limpar(v: unknown, profundidade = 0): unknown {
  if (typeof v === "string") return contemMarca(v) ? undefined : v;
  if (profundidade > 8 || v === null || typeof v !== "object") return v;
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
  request?: { data?: unknown; cookies?: unknown; headers?: Record<string, string>; [k: string]: unknown };
  user?: { ip_address?: string | null; [k: string]: unknown };
  extra?: Record<string, unknown>;
  breadcrumbs?: { message?: string; data?: Record<string, unknown>; [k: string]: unknown }[];
  [k: string]: unknown;
}

export function filtrarEventoSentry<T extends EventoSentryLike>(evento: T): T {
  const e: EventoSentryLike = { ...evento };

  if (e.request) {
    const { data: _d, cookies: _c, headers, ...resto } = e.request;
    void _d;
    void _c;
    const r: NonNullable<EventoSentryLike["request"]> = { ...resto };
    if (headers) {
      r.headers = Object.fromEntries(
        Object.entries(headers).filter(([k]) => !["authorization", "cookie"].includes(k.toLowerCase())),
      );
    }
    e.request = r;
  }

  if (e.user) {
    const { ip_address: _ip, ...resto } = e.user;
    void _ip;
    e.user = resto;
  }

  if (e.extra) e.extra = limpar(e.extra) as Record<string, unknown>;

  if (e.breadcrumbs) {
    e.breadcrumbs = e.breadcrumbs
      .map((b) => {
        const l = limpar(b) as NonNullable<EventoSentryLike["breadcrumbs"]>[number];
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
