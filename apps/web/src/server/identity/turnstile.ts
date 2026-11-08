import { DanfyError } from "@danfy/core";

const URL_VERIFICACAO = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verificarTurnstile(
  token: string | undefined,
  ip: string | null,
  deps: { secret: string; fetch: typeof fetch; timeoutMs?: number },
): Promise<void> {
  const falha = () => new DanfyError("NAO_AUTENTICADO", { motivo: "TURNSTILE" });
  if (!token) throw falha();
  const corpo = new URLSearchParams({ secret: deps.secret, response: token });
  if (ip) corpo.set("remoteip", ip);
  let ok = false;
  try {
    const r = await deps.fetch(URL_VERIFICACAO, {
      method: "POST",
      body: corpo,
      signal: AbortSignal.timeout(deps.timeoutMs ?? 3000),
    });
    const j = (await r.json()) as { success?: unknown };
    ok = j.success === true;
  } catch {
    ok = false;
  }
  if (!ok) throw falha();
}
