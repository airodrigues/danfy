import { createHash, randomBytes } from "node:crypto";
import { DanfyError } from "@danfy/core";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { apiKeys } from "../db/schema";
import { ErroApp } from "../erros-app";
import type { Identidade } from "./session";

const PREFIXO_CHAVE = "dfy_live_";
const ALFABETO = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const TAMANHO_BASE62 = 43; // ceil(256 / log2(62))

function base62(bytes: Buffer): string {
  let n = BigInt(`0x${bytes.toString("hex")}`);
  let out = "";
  while (n > 0n) {
    out = ALFABETO[Number(n % 62n)]! + out;
    n /= 62n;
  }
  return out.padStart(TAMANHO_BASE62, "0");
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function criarChave(
  db: Db,
  p: { orgId: string; nome: string; por: string },
): Promise<{ id: string; chave: string; prefixo: string }> {
  const nome = p.nome.trim();
  if (nome.length < 1 || nome.length > 60) throw new ErroApp("VALIDACAO", "nome");
  const chave = PREFIXO_CHAVE + base62(randomBytes(32));
  const prefixo = chave.slice(0, 12);
  const [linha] = await db
    .insert(apiKeys)
    .values({ orgId: p.orgId, nome, prefixo, hashSha256: sha256(chave), criadoPor: p.por })
    .returning({ id: apiKeys.id });
  return { id: linha!.id, chave, prefixo };
}

export async function listarChaves(
  db: Db,
  orgId: string,
): Promise<
  { id: string; nome: string; prefixo: string; criadoEm: Date; ultimoUsoEm: Date | null; revogadaEm: Date | null }[]
> {
  return db
    .select({
      id: apiKeys.id,
      nome: apiKeys.nome,
      prefixo: apiKeys.prefixo,
      criadoEm: apiKeys.criadoEm,
      ultimoUsoEm: apiKeys.ultimoUsoEm,
      revogadaEm: apiKeys.revogadaEm,
    })
    .from(apiKeys)
    .where(eq(apiKeys.orgId, orgId))
    .orderBy(apiKeys.criadoEm);
}

export async function revogarChave(db: Db, p: { orgId: string; id: string }): Promise<void> {
  await db
    .update(apiKeys)
    .set({ revogadaEm: new Date() })
    .where(and(eq(apiKeys.id, p.id), eq(apiKeys.orgId, p.orgId), isNull(apiKeys.revogadaEm)));
}

export async function autenticarChave(
  db: Db,
  authorization: string | null,
): Promise<Extract<Identidade, { canal: "api" }>> {
  const nao = () => new DanfyError("NAO_AUTENTICADO");
  const m = /^[Bb][Ee][Aa][Rr][Ee][Rr] (dfy_live_[0-9A-Za-z]{43})$/.exec(authorization ?? "");
  if (!m) throw nao();
  const [k] = await db
    .select({ id: apiKeys.id, orgId: apiKeys.orgId, revogadaEm: apiKeys.revogadaEm })
    .from(apiKeys)
    .where(eq(apiKeys.hashSha256, sha256(m[1]!)))
    .limit(1);
  if (!k || k.revogadaEm !== null) throw nao();
  // Não bloqueia a resposta; rejeição capturada para nunca virar unhandled rejection.
  void Promise.resolve(db.update(apiKeys).set({ ultimoUsoEm: new Date() }).where(eq(apiKeys.id, k.id))).then(
    undefined,
    () => undefined,
  );
  return { canal: "api", orgId: k.orgId, apiKeyId: k.id };
}
