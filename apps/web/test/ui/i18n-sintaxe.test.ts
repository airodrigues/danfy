import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import pt from "../../messages/pt.json";

/** Caminhos de todas as mensagens-folha (strings). */
function folhas(obj: unknown, prefixo = ""): string[] {
  if (typeof obj === "string") return [prefixo];
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj).flatMap(([k, v]) => folhas(v, prefixo ? `${prefixo}.${k}` : k));
}

// Chaves "{" e "}" literais precisam de escape ICU ('{ ... }'); senão a mensagem quebra em tempo de execução.
describe("sintaxe ICU das mensagens", () => {
  for (const [locale, messages] of [["pt", pt], ["en", en]] as const) {
    it(`${locale}: nenhuma mensagem com sintaxe inválida`, () => {
      const invalidas: string[] = [];
      const t = createTranslator({
        locale,
        messages,
        onError: (e) => {
          if (e.code === "INVALID_MESSAGE") invalidas.push(e.message.slice(0, 160));
        },
      });
      for (const chave of folhas(messages)) {
        try {
          (t as unknown as (k: string) => string)(chave);
        } catch {
          /* valores ausentes em mensagens com placeholder não interessam aqui */
        }
      }
      expect(invalidas).toEqual([]);
    });
  }
});
