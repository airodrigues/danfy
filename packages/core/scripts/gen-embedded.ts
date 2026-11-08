// Gera os módulos TypeScript com os recursos embutidos que antes eram lidos do disco em tempo de execução
// (seguro para bundlers: nenhum readFileSync/readdirSync/new URL dinâmico no caminho do render):
//   src/reference/generated/xsd-sets.ts   ← src/reference/xsd/<conjunto>/*.xsd
//   src/reference/generated/icp-brasil.ts ← src/reference/icp-brasil/{roots,intermediates}/*.pem
// Uso: pnpm --filter @danfy/core gen-embedded   (test/embedded.test.ts falha se os gerados divergirem das fontes)

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REFERENCIA = join(RAIZ, "src", "reference");
const XSD_DIR = join(REFERENCIA, "xsd");
const ICP_DIR = join(REFERENCIA, "icp-brasil");
export const GERADOS_DIR = join(REFERENCIA, "generated");

const CABECALHO = (fonte: string): string =>
  `// gerado — não editar. Fonte: ${fonte}\n` +
  `// Regenerar com: pnpm --filter @danfy/core gen-embedded (scripts/gen-embedded.ts)\n\n`;

const PEM_RE = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

/** Fim de linha independe do checkout (core.autocrlf): sempre LF. */
const lf = (s: string): string => s.replace(/\r\n/g, "\n");
const porNome = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const str = (s: string): string => JSON.stringify(s);

/** Conteúdo como array de linhas (diff legível no git), unido por "\n" em tempo de carga. */
function literalMultilinha(conteudo: string, indent: string): string {
  const linhas = conteudo.split("\n").map((l) => `${indent}  ${str(l)},`);
  return `[\n${linhas.join("\n")}\n${indent}].join("\\n")`;
}

function gerarXsd(): string {
  const conjuntos = readdirSync(XSD_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(porNome);
  let out = CABECALHO("src/reference/xsd/<conjunto>/*.xsd");
  out += "/** Conjunto de esquemas (nome da pasta) → nome do arquivo → conteúdo (UTF-8, fim de linha LF). */\n";
  out += "export const XSD_SETS: Readonly<Record<string, Readonly<Record<string, string>>>> = {\n";
  for (const c of conjuntos) {
    out += `  ${str(c)}: {\n`;
    const arquivos = readdirSync(join(XSD_DIR, c))
      .filter((f) => f.toLowerCase().endsWith(".xsd"))
      .sort(porNome);
    for (const f of arquivos) {
      const conteudo = lf(readFileSync(join(XSD_DIR, c, f), "utf8"));
      out += `    ${str(f)}: ${literalMultilinha(conteudo, "    ")},\n`;
    }
    out += "  },\n";
  }
  out += "};\n";
  return out;
}

function pems(sub: string): { arquivo: string; pem: string }[] {
  const dir = join(ICP_DIR, sub);
  const saida: { arquivo: string; pem: string }[] = [];
  for (const f of readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".pem")).sort(porNome)) {
    for (const pem of lf(readFileSync(join(dir, f), "ascii")).match(PEM_RE) ?? []) saida.push({ arquivo: f, pem });
  }
  return saida;
}

function gerarIcp(): string {
  let out = CABECALHO("src/reference/icp-brasil/{roots,intermediates}/*.pem");
  for (const [nome, sub, doc] of [
    ["ICP_BRASIL_ROOTS", "roots", "Raízes ICP-Brasil (âncoras de confiança)"],
    ["ICP_BRASIL_INTERMEDIATES", "intermediates", "ACs intermediárias ICP-Brasil"],
  ] as const) {
    out += `/** ${doc}, em PEM, na ordem dos arquivos de \`${sub}/\`. */\n`;
    out += `export const ${nome}: readonly string[] = [\n`;
    for (const { arquivo, pem } of pems(sub)) out += `  // ${arquivo}\n  ${str(pem)},\n`;
    out += "];\n\n";
  }
  return out.replace(/\n\n$/, "\n");
}

function gerarAssetsBin(): string {
  const b64 = (p: string): string => readFileSync(join(REFERENCIA, p)).toString("base64");
  let out = CABECALHO("src/reference/{logo-nfse.png,fonts/Arimo-*.ttf}");
  out += "const decodificar = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));\n\n";
  for (const [nome, arq] of [
    ["LOGO_NFSE_PNG", "logo-nfse.png"],
    ["ARIMO_REGULAR", "fonts/Arimo-Regular.ttf"],
    ["ARIMO_BOLD", "fonts/Arimo-Bold.ttf"],
  ] as const) {
    out += `export const ${nome}: Uint8Array = decodificar(\n  ${str(b64(arq))},\n);\n\n`;
  }
  return out.replace(/\n\n$/, "\n");
}

/** Caminho (relativo a src/reference/generated) → conteúdo esperado. */
export function gerarEmbutidos(): Record<string, string> {
  return { "xsd-sets.ts": gerarXsd(), "icp-brasil.ts": gerarIcp(), "assets-bin.ts": gerarAssetsBin() };
}

function main(): void {
  for (const [nome, conteudo] of Object.entries(gerarEmbutidos())) {
    writeFileSync(join(GERADOS_DIR, nome), conteudo, "utf8");
    console.log(`gravado src/reference/generated/${nome}`);
  }
}

const entrada = process.argv[1];
if (entrada && resolve(entrada).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) main();
