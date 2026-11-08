"use client";

import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";

/**
 * Referência interativa do Scalar, auto-hospedada: o pacote vai no bundle e nada é buscado em CDN
 * (fontes padrão, telemetria, MCP e "Testar requisição" desligados).
 */
export function ApiReference({ url }: { url: string }) {
  return (
    <ApiReferenceReact
      configuration={{
        url,
        withDefaultFonts: false,
        hideClientButton: true,
        hideTestRequestButton: true,
        hideDarkModeToggle: true,
        telemetry: false,
        showDeveloperTools: "never",
        mcp: { disabled: true },
      }}
    />
  );
}
