import { ErroApp } from "../erros-app";

export type ResultadoAdmin = { ok: true } | { ok: false; codigo: "VALIDACAO" | "PROIBIDO" | "ERRO"; campo?: string };

export function resultadoDeErro(e: unknown): ResultadoAdmin {
  if (e instanceof ErroApp && (e.codigo === "VALIDACAO" || e.codigo === "PROIBIDO")) {
    return { ok: false, codigo: e.codigo, ...(e.campo ? { campo: e.campo } : {}) };
  }
  return { ok: false, codigo: "ERRO" };
}
