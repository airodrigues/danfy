import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { validateXML, type XMLFileInfo, type XMLValidationError } from "xmllint-wasm";
import { DanfyError } from "../errors.js";

export type XsdSchema = "nfse-1.01" | "evento-1.01";

const MAX_ERROS = 10;
const XSD_ROOT = new URL("../reference/xsd/", import.meta.url);

/** Conjuntos de esquemas embutidos, do mais novo para o mais antigo. Novo conjunto = uma linha. */
export const CONJUNTOS_XSD = [
  { nome: "pr-20261020", dir: "nfse-1.01-pr-20261020/" },
  { nome: "20260209", dir: "nfse-1.01-20260209/" },
] as const;
type Conjunto = (typeof CONJUNTOS_XSD)[number];

const PRINCIPAL: Record<XsdSchema, string> = {
  "nfse-1.01": "NFSe_v1.01.xsd",
  "evento-1.01": "evento_v1.01.xsd",
};

// Arquivos incluídos/importados pelos esquemas principais (ver README.md do diretório).
const INCLUIDOS: Record<XsdSchema, string[]> = {
  "nfse-1.01": ["tiposComplexos_v1.01.xsd", "tiposSimples_v1.01.xsd", "xmldsig-core-schema.xsd"],
  "evento-1.01": [
    "tiposEventos_v1.01.xsd",
    "tiposComplexos_v1.01.xsd",
    "tiposSimples_v1.01.xsd",
    "xmldsig-core-schema.xsd",
  ],
};

const cache = new Map<string, Promise<XMLFileInfo>>();

function carregar(c: Conjunto, fileName: string): Promise<XMLFileInfo> {
  const chave = c.dir + fileName;
  let p = cache.get(chave);
  if (!p) {
    p = readFile(fileURLToPath(new URL(chave, XSD_ROOT)), "utf8").then((contents) => ({
      fileName,
      contents,
    }));
    cache.set(chave, p);
  }
  return p;
}

function nomeLocal(token: string): string {
  return token.replace(/^\{[^}]*\}/, "");
}

/**
 * Extrai o nome do campo da mensagem do xmllint sem jamais usar valores do XML:
 * valores aparecem entre aspas simples; os nomes esperados vêm em "Expected is ( {ns}nome )".
 */
function campoDe(message: string): string {
  const esperado = /Expected is(?: one of)? \(\s*([^)]*)\)/.exec(message);
  if (esperado?.[1]) {
    const primeiro = /\{[^}]*\}[\w.-]+|[\w.-]+/.exec(esperado[1]);
    if (primeiro) return nomeLocal(primeiro[0]);
  }
  const elemento = /Element '([^']*)'/.exec(message)?.[1];
  const atributo = /attribute '([^']*)'/.exec(message)?.[1];
  if (elemento) {
    const nome = nomeLocal(elemento);
    return atributo ? `${nome}@${atributo}` : nome;
  }
  return "-";
}

function resumir(errors: ReadonlyArray<XMLValidationError>): { campo: string; linha: number }[] {
  const vistos = new Set<string>();
  const saida: { campo: string; linha: number }[] = [];
  for (const e of errors) {
    const campo = campoDe(e.message);
    const linha = e.loc?.lineNumber ?? 0;
    const chave = `${campo}:${linha}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({ campo, linha });
    if (saida.length >= MAX_ERROS) break;
  }
  return saida;
}

export async function validarEm(
  xml: string,
  schema: XsdSchema,
  c: Conjunto,
): Promise<XMLValidationError[]> {
  const principal = await carregar(c, PRINCIPAL[schema]);
  const preload = await Promise.all(INCLUIDOS[schema].map((f) => carregar(c, f)));
  const r = await validateXML({
    xml: [{ fileName: "documento.xml", contents: xml }],
    schema: [principal],
    preload,
  });
  return r.valid ? [] : [...r.errors];
}

/** Valida contra a família de esquemas: passa se for válido em qualquer conjunto embutido. */
export async function validateXsd(xml: string, schema: XsdSchema): Promise<void> {
  let errosNovo: XMLValidationError[] | undefined;
  try {
    for (const c of CONJUNTOS_XSD) {
      const erros = await validarEm(xml, schema, c);
      if (erros.length === 0) return;
      errosNovo ??= erros;
    }
  } catch (cause) {
    throw new DanfyError("ERRO_INTERNO", { motivo: "falha ao executar validador XSD" }, { cause });
  }
  throw new DanfyError("XSD_INVALIDO", {
    schema,
    leiautes: CONJUNTOS_XSD.map((c) => c.nome),
    erros: resumir(errosNovo ?? []),
  });
}
