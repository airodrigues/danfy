import { z } from "zod";

export const SituacaoSchema = z.enum(["normal", "cancelada", "substituida"]);
export type Situacao = z.infer<typeof SituacaoSchema>;

const BooleanoSchema = z.union([
  z.boolean(),
  z.enum(["true", "false"]).transform((v) => v === "true"),
]);

export const OpcoesGeracaoSchema = z.object({
  situacao: SituacaoSchema.optional(),
  canhoto: BooleanoSchema.optional(),
});
export type OpcoesGeracao = z.infer<typeof OpcoesGeracaoSchema>;

export const RespostaJsonSchema = z.object({
  id: z.string(),
  chave: z.string(),
  numero: z.string(),
  pdfBase64: z.string(),
  pdfUrl: z.string(),
});
export type RespostaJson = z.infer<typeof RespostaJsonSchema>;

export const ErroSchema = z.object({
  codigo: z.string(),
  mensagem: z.string(),
  detalhes: z.record(z.string(), z.unknown()),
});
export type CorpoErro = z.infer<typeof ErroSchema>;
