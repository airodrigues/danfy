import { createHmac } from "node:crypto";

export function ipDaRequisicao(headers: Headers): string | null {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const primeiro = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return primeiro ? primeiro : null;
}

/** HMAC-SHA256 hex: o IP em claro nunca é persistido. */
export function hashIp(ip: string, segredo: string): string {
  if (!segredo) throw new Error("hashIp: segredo vazio");
  return createHmac("sha256", segredo).update(ip).digest("hex");
}
