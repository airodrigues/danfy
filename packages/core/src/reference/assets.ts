import { readFileSync } from "node:fs";

// Recursos binários embutidos no pacote, lidos uma vez no carregamento do módulo (sem rede).
// Cada `new URL("./literal", import.meta.url)` é literal de propósito: bundlers (webpack/Next, Vite, esbuild com
// plugin) reconhecem esse padrão e copiam o arquivo para a saída. Não troque por caminho calculado.
const carregar = (url: URL): Uint8Array => new Uint8Array(readFileSync(url));

/** Logotipo NFS-e (PNG). Derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md. */
export const LOGO_NFSE_PNG: Uint8Array = carregar(new URL("./logo-nfse.png", import.meta.url));
/** Arimo Regular (TTF estático, SIL OFL 1.1) — ver fonts/README.md. */
export const ARIMO_REGULAR: Uint8Array = carregar(new URL("./fonts/Arimo-Regular.ttf", import.meta.url));
/** Arimo Bold (TTF estático, SIL OFL 1.1) — ver fonts/README.md. */
export const ARIMO_BOLD: Uint8Array = carregar(new URL("./fonts/Arimo-Bold.ttf", import.meta.url));
