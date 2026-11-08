import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";
import { CABECALHOS_SEGURANCA } from "./src/server/csp";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  // O motor é consumido como código-fonte TypeScript (src/index.ts).
  transpilePackages: ["@danfy/core"],
  // O WASM do xmllint é carregado em tempo de execução, fora do bundle.
  serverExternalPackages: ["xmllint-wasm"],
  output: "standalone",
  // Textos legais lidos do disco em tempo de execução (content/*.md).
  outputFileTracingIncludes: { "/*": ["./content/**/*"] },
  agentRules: false,
  // Cabeçalhos para o que o proxy não cobre (API, arquivos estáticos). As páginas recebem o conjunto
  // completo (com CSP e nonce) do proxy, que sobrescreve estes valores idênticos.
  async headers() {
    const base = Object.entries(CABECALHOS_SEGURANCA).map(([key, value]) => ({ key, value }));
    return [
      { source: "/:path*", headers: base },
      // Respostas de API não renderizam nada: política mínima.
      {
        source: "/api/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }],
      },
    ];
  },
  webpack(cfg) {
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default withNextIntl(config);
