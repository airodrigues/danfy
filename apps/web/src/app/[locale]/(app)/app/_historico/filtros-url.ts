import { intervaloValido } from "../../../../../server/renders/periodo";
import type { PeriodoHistorico } from "../../../../../server/renders/queries";

/** Estado dos filtros na URL (`?periodo=&status=&canal=&q=&cursor=`), para o link ser compartilhável. */
export interface FiltrosUrl {
  periodo: PeriodoHistorico;
  status?: "sucesso" | "erro";
  canal?: "web" | "api";
  q?: string;
  cursor?: string;
}

export const PERIODO_PADRAO = "30d";

type Parametros = Record<string, string | string[] | undefined>;

function um(v: string | string[] | undefined): string | undefined {
  const x = Array.isArray(v) ? v[0] : v;
  return x === undefined || x === "" ? undefined : x;
}

/** Valores desconhecidos caem no padrão: a URL é entrada do usuário. */
export function lerFiltros(p: Parametros): FiltrosUrl {
  const periodo = um(p["periodo"]);
  const de = um(p["de"]);
  const ate = um(p["ate"]);
  const status = um(p["status"]);
  const canal = um(p["canal"]);
  const q = um(p["q"])?.trim().slice(0, 100);
  const cursor = um(p["cursor"]);
  return {
    periodo:
      de && ate && intervaloValido(de, ate)
        ? { de, ate }
        : periodo === "7d" || periodo === "90d"
          ? periodo
          : PERIODO_PADRAO,
    ...(status === "sucesso" || status === "erro" ? { status } : {}),
    ...(canal === "web" || canal === "api" ? { canal } : {}),
    ...(q ? { q } : {}),
    ...(cursor ? { cursor } : {}),
  };
}

/** Query da URL para o filtro; omite o que é padrão. */
export function paraQuery(f: FiltrosUrl, incluirCursor = false): Record<string, string> {
  const r: Record<string, string> = {};
  if (typeof f.periodo === "object") {
    r["de"] = f.periodo.de;
    r["ate"] = f.periodo.ate;
  } else if (f.periodo !== PERIODO_PADRAO) r["periodo"] = f.periodo;
  if (f.status) r["status"] = f.status;
  if (f.canal) r["canal"] = f.canal;
  if (f.q) r["q"] = f.q;
  if (incluirCursor && f.cursor) r["cursor"] = f.cursor;
  return r;
}

/** Há algo além do padrão (distingue "nada ainda" de "nada com esses filtros"). */
export function temFiltros(f: FiltrosUrl): boolean {
  return Object.keys(paraQuery(f)).length > 0;
}
