import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  // O motor é consumido como código-fonte TypeScript (src/index.ts).
  transpilePackages: ["@danfy/core"],
  // O WASM do xmllint é carregado em tempo de execução, fora do bundle.
  serverExternalPackages: ["xmllint-wasm"],
  output: "standalone",
  agentRules: false,
  webpack(cfg) {
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    cfg.module.rules.push({ test: /reference[\\/]assets\.ts$/, parser: { url: false } });
    return cfg;
  },
};

export default withNextIntl(config);
