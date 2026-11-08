import { validateXML, type XMLFileInfo, type XMLValidationError } from "xmllint-wasm";
import { DanfyError } from "../errors.js";
import { XSD_SETS } from "../reference/generated/xsd-sets.js";

export type XsdSchema = "nfse-1.01" | "evento-1.01";

const MAX_ERROS = 10;

/**
 * Conjuntos de esquemas embutidos, do mais novo para o mais antigo. Novo conjunto = pasta em reference/xsd,
 * `pnpm --filter @danfy/core gen-embedded` e uma linha aqui. `dir` = chave em XSD_SETS (nome da pasta).
 */
export const CONJUNTOS_XSD = [
  { nome: "pr-20261020", dir: "nfse-1.01-pr-20261020" },
  { nome: "20260209", dir: "nfse-1.01-20260209" },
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

/** Esquemas vêm do módulo gerado (sem leitura de disco em tempo de execução; seguro para bundlers). */
function carregar(c: Conjunto, fileName: string): XMLFileInfo {
  const contents = XSD_SETS[c.dir]?.[fileName];
  if (contents === undefined) throw new Error(`esquema embutido ausente: ${c.dir}/${fileName}`);
  return { fileName, contents };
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
  const principal = carregar(c, PRINCIPAL[schema]);
  const preload = INCLUIDOS[schema].map((f) => carregar(c, f));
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
