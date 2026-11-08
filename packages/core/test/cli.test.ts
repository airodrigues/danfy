import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";
import { anonFixture, hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.ts");
const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");

function danfy(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, ["--import", "tsx", CLI, ...args], { cwd: PKG, encoding: "utf8", timeout: 60_000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const temps: string[] = [];
function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "danfy-cli-"));
  temps.push(d);
  return d;
}
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

const DPS = '<?xml version="1.0" encoding="UTF-8"?><DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"/>';

// retry: em Windows/OneDrive o processo filho às vezes falha com EBUSY ao ler node_modules enquanto outros workers leem.
describe("CLI danfy", { retry: 2 }, () => {
  it("DPS -> sai com 1 e imprime TIPO_NAO_SUPORTADO: mensagem pt-BR", () => {
    const dir = tempDir();
    const xml = join(dir, "dps.xml");
    writeFileSync(xml, DPS);
    const r = danfy("render", xml);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("TIPO_NAO_SUPORTADO: O tipo de documento XML não é suportado");
    expect(existsSync(join(dir, "dps.pdf"))).toBe(false);
  }, 60_000);

  it("fixture anonimizada (assinatura inválida) -> ASSINATURA_INVALIDA, sem conteúdo do XML na saída", () => {
    const dir = tempDir();
    const xml = join(dir, "anon.xml");
    const conteudo = anonFixture("anon-prod-1.xml");
    writeFileSync(xml, conteudo);
    const r = danfy("render", xml);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^ASSINATURA_INVALIDA: /);
    const nome = /<xNome>([^<]+)<\/xNome>/.exec(conteudo)![1]!;
    expect(r.stdout + r.stderr).not.toContain(nome);
  }, 60_000);

  it("argumentos inválidos -> sai com 1 e mostra o uso", () => {
    expect(danfy().status).toBe(1);
    const r = danfy("render", "x.xml", "--situacao", "talvez");
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toContain("uso: danfy render");
  }, 60_000);

  it("arquivo inexistente -> sai com 1", () => {
    const r = danfy("render", join(tempDir(), "nao-existe.xml"));
    expect(r.status).toBe(1);
  }, 60_000);
});

describe.skipIf(!hasPrivateFixtures)("CLI danfy (fixtures privadas)", { retry: 2 }, () => {
  it("NFS-e real -> PDF de 1 página ao lado da entrada; imprime o caminho", async () => {
    const nota = listPrivateNfse()[0]!;
    const dir = tempDir();
    const xml = join(dir, "nota.xml");
    writeFileSync(xml, nota.xml);
    const r = danfy("render", xml);
    expect(r.status, r.stdout).toBe(0);
    const pdf = join(dir, "nota.pdf");
    expect(r.stdout.trim()).toBe(pdf);
    expect((await PDFDocument.load(readFileSync(pdf))).getPageCount()).toBe(1);
  }, 60_000);

  it("-o, --evento e --canhoto", async () => {
    const nota = listPrivateNfse().find((n) => n.evento !== undefined)!;
    const dir = tempDir();
    writeFileSync(join(dir, "nota.xml"), nota.xml);
    writeFileSync(join(dir, "evento.xml"), nota.evento!);
    const saida = join(dir, "saida.pdf");
    const r = danfy("render", join(dir, "nota.xml"), "--evento", join(dir, "evento.xml"), "--canhoto", "-o", saida);
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout.trim()).toBe(saida);
    expect((await PDFDocument.load(readFileSync(saida))).getPageCount()).toBe(1);
    expect(existsSync(join(dir, "nota.pdf"))).toBe(false);
  }, 60_000);
});
