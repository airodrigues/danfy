import { renderSemAssinatura } from "@danfy/core/testing";
import { servirRender } from "../../src/server/render/protocolo";

// Com o XML "LENTO" bloqueia o thread por 2 s (exercita o corte de tempo); com qualquer outro, gera normalmente.
servirRender((input) => {
  if (input.xml === "LENTO" || input.xml === "MUITO-LENTO") {
    const fim = Date.now() + (input.xml === "LENTO" ? 2000 : 15_000);
    while (Date.now() < fim) {
      /* ocupado */
    }
  }
  return renderSemAssinatura(input);
});
