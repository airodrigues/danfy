import { readFileSync } from "node:fs";

// Recursos binários embutidos no pacote, lidos uma vez no carregamento do módulo (sem rede).
const carregar = (rel: string): Uint8Array => new Uint8Array(readFileSync(new URL(rel, import.meta.url)));

/** Logotipo NFS-e (PNG). Derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md. */
export const LOGO_NFSE_PNG: Uint8Array = carregar("./logo-nfse.png");
/** Arimo Regular (TTF estático, SIL OFL 1.1) — ver fonts/README.md. */
export const ARIMO_REGULAR: Uint8Array = carregar("./fonts/Arimo-Regular.ttf");
/** Arimo Bold (TTF estático, SIL OFL 1.1) — ver fonts/README.md. */
export const ARIMO_BOLD: Uint8Array = carregar("./fonts/Arimo-Bold.ttf");
