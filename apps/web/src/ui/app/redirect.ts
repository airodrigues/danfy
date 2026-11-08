/**
 * O `redirect()` de uma Server Action chega ao cliente como uma exceção especial do Next
 * (`digest` começa com NEXT_REDIRECT). Um `catch` genérico não pode engoli-la: quem trata erros
 * chama isto primeiro para deixar o redirecionamento seguir.
 */
export function rethrowRedirect(e: unknown): void {
  const digest = (e as { digest?: unknown } | null)?.digest;
  if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw e;
}
