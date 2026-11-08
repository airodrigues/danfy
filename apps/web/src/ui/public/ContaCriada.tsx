"use client";

import { useEffect } from "react";
import { rastrear } from "../analytics";

/**
 * Dispara `conta_criada` na primeira entrada após a confirmação: o link do e-mail leva a `?conta=nova`.
 * O parâmetro é removido da URL em seguida, então recarregar a página não repete o evento.
 */
export function ContaCriada() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("conta") !== "nova") return;
    rastrear("conta_criada");
    url.searchParams.delete("conta");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  return null;
}
