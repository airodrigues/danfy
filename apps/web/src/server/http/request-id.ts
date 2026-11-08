import { randomBytes } from "node:crypto";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export function base62(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = "";
  while (n > 0n) {
    s = BASE62[Number(n % 62n)] + s;
    n /= 62n;
  }
  return s;
}

// 16 bytes = 128 bits -> até 22 caracteres base62; completa com zeros à esquerda.
export function novoRequestId(): string {
  return "req_" + base62(randomBytes(16)).padStart(22, "0");
}
