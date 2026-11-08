export { LAYOUT_VERSAO, MOTOR_VERSAO } from "./version.js";
export { DanfyError, mensagem } from "./errors.js";
export type { ErrorCode, Locale } from "./errors.js";
export { render } from "./render.js";
export type { RenderInput, RenderOptions, RenderDeps, RenderResult } from "./render.js";
export type { DocumentoMetadados } from "./documents/danfse/model.js";
export type { SignerPolicy } from "./validation/signature.js";
export type { TrustStore } from "./validation/trust-store.js";
export { loadIcpBrasilTrustStore } from "./validation/trust-store.js";
