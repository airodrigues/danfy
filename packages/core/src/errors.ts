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
    "pt-BR": "O arquivo não é uma NFS-e de Padrão Nacional.",
    en: "The file is not a national standard (Padrão Nacional) NFS-e.",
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

/** Mensagens específicas de TIPO_NAO_SUPORTADO por `detalhes.motivo` (ver `detectDocument`). */
const TIPO_POR_MOTIVO: Record<string, Record<Locale, string>> = {
  DPS: {
    "pt-BR": "Este arquivo é uma DPS; envie o XML da NFS-e autorizada.",
    en: "This file is a DPS; please send the authorized NFS-e XML.",
  },
  NFE55: {
    "pt-BR": "Este arquivo é uma NF-e modelo 55 (DANFE), que ainda não é suportada; envie o XML de uma NFS-e.",
    en: "This file is an NF-e model 55 (DANFE), which is not supported yet; please send an NFS-e XML.",
  },
};

/**
 * Mensagem amigável por código e idioma. `detalhes` (o `DanfyError.detalhes`, que nunca contém texto do XML)
 * refina a mensagem: hoje só `motivo` de TIPO_NAO_SUPORTADO ("DPS", "NFE55"; outros → mensagem genérica).
 */
export function mensagem(codigo: ErrorCode, locale: Locale, detalhes?: Record<string, unknown>): string {
  if (codigo === "TIPO_NAO_SUPORTADO") {
    const motivo = detalhes?.motivo;
    if (typeof motivo === "string" && Object.hasOwn(TIPO_POR_MOTIVO, motivo)) return TIPO_POR_MOTIVO[motivo]![locale];
  }
  return MENSAGENS[codigo][locale];
}

const NOME_SEGURO_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

/** Causa sanitizada de erros de terceiros: só o nome da classe do erro (nunca mensagem, stack ou propriedades). */
export interface CausaExterna {
  readonly name: string;
}

/**
 * Nunca guarda um objeto de erro de biblioteca (xmldom, xmllint-wasm, xml-crypto, pdf-lib...): mensagens e
 * propriedades deles podem conter trechos do XML. DanfyError é mantido (já é seguro); o resto vira `{ name }`.
 */
function causaSegura(cause: unknown): DanfyError | CausaExterna | undefined {
  if (cause === undefined) return undefined;
  if (cause instanceof DanfyError) return cause;
  if (cause instanceof Error) {
    let name = "Error";
    try {
      if (typeof cause.name === "string" && NOME_SEGURO_RE.test(cause.name)) name = cause.name;
    } catch {
      // getter hostil: mantém "Error"
    }
    return Object.freeze({ name });
  }
  return Object.freeze({ name: cause === null ? "null" : typeof cause });
}

/**
 * Erro do motor. Seguro para log: `message` vem de `mensagem`, `detalhes` só tem nomes de campo, caminhos e
 * códigos, e `cause` é outro DanfyError ou `{ name }` (erros de bibliotecas nunca são guardados).
 */
export class DanfyError extends Error {
  readonly codigo: ErrorCode;
  readonly detalhes: Record<string, unknown>;
  readonly httpStatus: number;
  declare readonly cause?: DanfyError | CausaExterna;

  constructor(codigo: ErrorCode, detalhes: Record<string, unknown> = {}, options?: { cause?: unknown }) {
    const cause = causaSegura(options?.cause);
    super(mensagem(codigo, "pt-BR", detalhes), cause === undefined ? undefined : { cause });
    this.name = "DanfyError";
    this.codigo = codigo;
    this.detalhes = detalhes;
    this.httpStatus = HTTP_STATUS[codigo];
  }
}
