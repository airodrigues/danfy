import { DanfyError, type ErrorCode } from "@danfy/core";

const CODIGOS: ErrorCode[] = [
  "NAO_AUTENTICADO",
  "ARQUIVO_GRANDE",
  "XML_MALFORMADO",
  "TIPO_NAO_SUPORTADO",
  "XSD_INVALIDO",
  "ASSINATURA_INVALIDA",
  "EVENTO_INVALIDO",
  "LIMITE_EXCEDIDO",
  "ERRO_RENDERIZACAO",
  "ERRO_INTERNO",
];

/** O HTTP vem do próprio DanfyError do core: uma única fonte para API, OpenAPI e documentação. */
export const CODIGOS_ERRO: { codigo: ErrorCode; status: number }[] = CODIGOS.map((codigo) => ({
  codigo,
  status: new DanfyError(codigo).httpStatus,
}));

export interface LinhaErro {
  codigo: string;
  status: number;
  quando: string;
  fazer: string;
}

/** `fazer` reaproveita as dicas de messages.erros (as mesmas da home). */
export function montarLinhasErros(
  dicas: Record<string, { dica: string }>,
  quando: Record<string, string>,
): LinhaErro[] {
  return CODIGOS_ERRO.map(({ codigo, status }) => ({
    codigo,
    status,
    quando: quando[codigo] ?? "",
    fazer: dicas[codigo]?.dica ?? "",
  }));
}
