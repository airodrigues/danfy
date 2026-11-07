export type ErrorCode =
  | "NAO_AUTENTICADO"
  | "ARQUIVO_GRANDE"
  | "XML_MALFORMADO"
  | "TIPO_NAO_SUPORTADO"
  | "XSD_INVALIDO"
  | "ASSINATURA_INVALIDA"
  | "EVENTO_INVALIDO"
  | "LIMITE_EXCEDIDO"
  | "ERRO_RENDERIZACAO"
  | "ERRO_INTERNO";

export type Locale = "pt-BR" | "en";

const HTTP_STATUS: Record<ErrorCode, number> = {
  NAO_AUTENTICADO: 401,
  ARQUIVO_GRANDE: 413,
  XML_MALFORMADO: 422,
  TIPO_NAO_SUPORTADO: 422,
  XSD_INVALIDO: 422,
  ASSINATURA_INVALIDA: 422,
  EVENTO_INVALIDO: 422,
  LIMITE_EXCEDIDO: 429,
  ERRO_RENDERIZACAO: 500,
  ERRO_INTERNO: 500,
};

const MENSAGENS: Record<ErrorCode, Record<Locale, string>> = {
  NAO_AUTENTICADO: {
    "pt-BR": "Credenciais ausentes ou inválidas; a requisição não foi autenticada.",
    en: "Missing or invalid credentials; the request was not authenticated.",
  },
  ARQUIVO_GRANDE: {
    "pt-BR": "O arquivo XML excede o tamanho máximo permitido.",
    en: "The XML file exceeds the maximum allowed size.",
  },
  XML_MALFORMADO: {
    "pt-BR": "O XML está malformado ou usa construções não permitidas (DTD, codificação diferente de UTF-8).",
    en: "The XML is malformed or uses disallowed constructs (DTD, encoding other than UTF-8).",
  },
  TIPO_NAO_SUPORTADO: {
    "pt-BR": "O tipo de documento XML não é suportado; esperado NFS-e, DPS ou evento de NFS-e.",
    en: "The XML document type is not supported; expected NFS-e, DPS or NFS-e event.",
  },
  XSD_INVALIDO: {
    "pt-BR": "O XML não é válido segundo o esquema (XSD) da NFS-e.",
    en: "The XML is not valid against the NFS-e schema (XSD).",
  },
  ASSINATURA_INVALIDA: {
    "pt-BR": "A assinatura digital do XML é inválida; a geração do DANFSe foi recusada.",
    en: "The XML digital signature is invalid; DANFSe generation was refused.",
  },
  EVENTO_INVALIDO: {
    "pt-BR": "O evento da NFS-e é inválido ou não é aplicável ao documento informado.",
    en: "The NFS-e event is invalid or not applicable to the given document.",
  },
  LIMITE_EXCEDIDO: {
    "pt-BR": "Limite de requisições excedido; tente novamente mais tarde.",
    en: "Rate limit exceeded; try again later.",
  },
  ERRO_RENDERIZACAO: {
    "pt-BR": "Falha ao renderizar o PDF do DANFSe.",
    en: "Failed to render the DANFSe PDF.",
  },
  ERRO_INTERNO: {
    "pt-BR": "Erro interno inesperado.",
    en: "Unexpected internal error.",
  },
};

/** Mensagem amigável por código e idioma. `detalhes` é aceito para evolução futura e nunca contém texto do XML. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function mensagem(codigo: ErrorCode, locale: Locale, _detalhes?: Record<string, unknown>): string {
  return MENSAGENS[codigo][locale];
}

export class DanfyError extends Error {
  readonly codigo: ErrorCode;
  readonly detalhes: Record<string, unknown>;
  readonly httpStatus: number;

  constructor(codigo: ErrorCode, detalhes: Record<string, unknown> = {}, options?: { cause?: unknown }) {
    super(mensagem(codigo, "pt-BR", detalhes), options);
    this.name = "DanfyError";
    this.codigo = codigo;
    this.detalhes = detalhes;
    this.httpStatus = HTTP_STATUS[codigo];
  }
}
