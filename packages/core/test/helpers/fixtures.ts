import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export { LAYOUT_VERSAO, MOTOR_VERSAO } from "../../src/version.js";

function findRepoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error("raiz do repositório não encontrada");
    dir = parent;
  }
}

const REPO_ROOT = findRepoRoot();
const PRIVATE_DIR = join(REPO_ROOT, "fixtures-private");
const ANON_DIR = join(REPO_ROOT, "packages", "core", "test", "fixtures", "anon");

/**
 * Presença de `fixtures-private/`. Sem ela, os testes que dependem dela são pulados (`describe.skipIf`), a menos que
 * `REQUIRE_PRIVATE_FIXTURES=1`: aí a ausência é falha (lança ao importar este módulo), para que uma máquina que
 * deveria ter as fixtures não passe "verde" pulando tudo.
 */
export function verificarFixturesPrivadas(existe: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!existe && env.REQUIRE_PRIVATE_FIXTURES === "1") {
    throw new Error("REQUIRE_PRIVATE_FIXTURES=1, mas fixtures-private/ não existe na raiz do repositório");
  }
  return existe;
}

export const hasPrivateFixtures: boolean = verificarFixturesPrivadas(existsSync(PRIVATE_DIR));

export function privateFixture(name: string): string {
  return readFileSync(join(PRIVATE_DIR, name), "utf8");
}

export function anonFixture(name: string): string {
  return readFileSync(join(ANON_DIR, name), "utf8");
}

export interface PrivateNfse {
  xml: string;
  officialPdf?: Uint8Array;
  name: string;
  chave: string;
  evento?: string;
}

function rootElement(xml: string): string | undefined {
  const m = /<([A-Za-z_][\w.-]*)[\s>/]/.exec(xml.replace(/^\uFEFF/, "").replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, ""));
  return m?.[1];
}

export function listPrivateNfse(): PrivateNfse[] {
  const files = readdirSync(PRIVATE_DIR);
  const pdfs = files.filter((f) => f.toLowerCase().endsWith(".pdf"));
  const xmls = files
    .filter((f) => f.toLowerCase().endsWith(".xml"))
    .map((name) => ({ name, xml: privateFixture(name) }));

  const eventos = xmls.filter((x) => rootElement(x.xml) === "evento");
  const result: PrivateNfse[] = [];
  for (const { name, xml } of xmls) {
    if (rootElement(xml) !== "NFSe") continue;
    const chave = /<infNFSe[^>]*\bId="NFS(\d{50})"/.exec(xml)?.[1];
    if (!chave) throw new Error(`Id da infNFSe não encontrado em ${name}`);
    const dpsId = /<infDPS[^>]*\bId="DPS(\d{42})"/.exec(xml)?.[1];
    const pdfName = pdfs.find(
      (p) => p.includes(chave) || (dpsId !== undefined && p.includes(dpsId)),
    );
    const item: PrivateNfse = { xml, name, chave };
    if (pdfName) item.officialPdf = new Uint8Array(readFileSync(join(PRIVATE_DIR, pdfName)));
    const ev = eventos.find((e) => /<chNFSe>\s*(\d{50})\s*<\/chNFSe>/.exec(e.xml)?.[1] === chave);
    if (ev) item.evento = ev.xml;
    result.push(item);
  }
  return result;
}
