import { createRequire } from "node:module";
import path from "node:path";
import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";
import { CABECALHOS_SEGURANCA } from "./src/server/csp";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// O xmllint-wasm abre `xmllint.wasm` (numa worker thread) por um caminho montado em tempo de execução, que o
// rastreador de arquivos do build não enxerga: sem incluí-lo à mão, o deploy (Vercel/standalone) fica sem o
// arquivo e toda validação XSD falha. Caminho resolvido a partir do @danfy/core (onde a dependência mora).
const dirXmllint = path.dirname(
  createRequire(path.resolve(process.cwd(), "../../packages/core/package.json")).resolve("xmllint-wasm/package.json"),
);
const wasmXmllint = path.relative(process.cwd(), path.join(dirXmllint, "xmllint.wasm")).split(path.sep).join("/");

const config: NextConfig = {
  // O motor é consumido como código-fonte TypeScript (src/index.ts).
  transpilePackages: ["@danfy/core"],
  // O WASM do xmllint é carregado em tempo de execução, fora do bundle.
  serverExternalPackages: ["xmllint-wasm"],
  output: "standalone",
  // Textos legais lidos do disco em tempo de execução (content/*.md).
  outputFileTracingIncludes: { "/*": ["./content/**/*", wasmXmllint] },
  agentRules: false,
  // Cabeçalhos para o que o proxy não cobre (API, arquivos estáticos). As páginas recebem o conjunto
  // completo (com CSP e nonce) do proxy, que sobrescreve estes valores idênticos.
  async headers() {
    const base = Object.entries(CABECALHOS_SEGURANCA).map(([key, value]) => ({ key, value }));
    return [
      // X-Frame-Options (e não CSP) aqui: páginas que escapam do proxy (caminhos com ponto) continuam sem moldura,
      // sem risco de duas CSPs conflitantes com a do proxy.
      { source: "/:path*", headers: [...base, { key: "X-Frame-Options", value: "DENY" }] },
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
