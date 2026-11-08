// Recursos binários embutidos como módulo gerado (base64 decodificado uma vez no carregamento): sem fs nem URL,
// portanto seguros para qualquer bundler/implantação. Fontes em src/reference/{logo-nfse.png,fonts/};
// regenerar com `pnpm --filter @danfy/core gen-embedded`.
// Logotipo NFS-e (PNG): derivado de wedigibrasil/notaas-danfse (MIT) — ver THIRD_PARTY_NOTICES.md.
// Arimo Regular/Bold (TTF estático, SIL OFL 1.1) — ver fonts/README.md.
export { LOGO_NFSE_PNG, ARIMO_REGULAR, ARIMO_BOLD } from "./generated/assets-bin.js";
