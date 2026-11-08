import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { anonFixture, hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";

const BIN = join(dirname(fileURLToPath(import.meta.url)), "..", "bin", "danfy.mjs");

/** Executa o CLI no próprio processo, capturando as saídas. */
async function danfy(...args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const status = await main(args, { out: (l) => out.push(l), err: (l) => err.push(l) });
  return { status, stdout: out.join("\n"), stderr: err.join("\n") };
}

const ERRO_AMBIENTE = /EBUSY|EPERM/;

/**
 * Executa o launcher `bin/danfy.mjs` num processo filho. Repete só em erro conhecido de ambiente (Windows/OneDrive:
 * EBUSY/EPERM ao ler node_modules enquanto outros workers leem), registrando a repetição.
 */
function danfyProcesso(cwd: string, ...args: string[]): { status: number | null; stdout: string; stderr: string } {
  for (let tentativa = 1; ; tentativa++) {
    const r = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8", timeout: 60_000 });
    const ambiente = ERRO_AMBIENTE.test(r.stderr ?? "") || ERRO_AMBIENTE.test(r.error?.message ?? "");
    if (!ambiente || tentativa >= 3) return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    console.warn(`[cli.test] erro de ambiente (EBUSY/EPERM) no processo filho; repetindo (tentativa ${tentativa + 1})`);
  }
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

describe("CLI danfy", () => {
  it("DPS -> sai com 1 e imprime TIPO_NAO_SUPORTADO: mensagem pt-BR", async () => {
    const dir = tempDir();
    const xml = join(dir, "dps.xml");
    writeFileSync(xml, DPS);
    const r = await danfy("render", xml);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe("TIPO_NAO_SUPORTADO: O tipo de documento XML não é suportado; esperado NFS-e, DPS ou evento de NFS-e.");
    expect(existsSync(join(dir, "dps.pdf"))).toBe(false);
  });

  it("fixture anonimizada (assinatura inválida) -> ASSINATURA_INVALIDA, sem conteúdo do XML na saída", async () => {
    const dir = tempDir();
    const xml = join(dir, "anon.xml");
    const conteudo = anonFixture("anon-prod-1.xml");
    writeFileSync(xml, conteudo);
    const r = await danfy("render", xml);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^ASSINATURA_INVALIDA: /);
    const nome = /<xNome>([^<]+)<\/xNome>/.exec(conteudo)![1]!;
    expect(r.stdout + r.stderr).not.toContain(nome);
  });

  it("argumentos inválidos -> sai com 1 e mostra o uso", async () => {
    expect((await danfy()).status).toBe(1);
    for (const args of [["render", "x.xml", "--situacao", "talvez"], ["render"], ["outro", "x.xml"], ["render", "x.xml", "--xyz"]]) {
      const r = await danfy(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("uso: danfy render");
    }
  });

  it("arquivo inexistente -> sai com 1 e cita só o caminho", async () => {
    const xml = join(tempDir(), "nao-existe.xml");
    const r = await danfy("render", xml);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`erro: não foi possível ler o arquivo ${xml}`);
  });

  it("smoke: launcher bin/danfy.mjs funciona a partir de outra pasta (cwd temporário)", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "dps.xml"), DPS);
    const r = danfyProcesso(dir, "render", "dps.xml");
    expect(r.status, r.stderr).toBe(1);
    expect(r.stdout).toContain("TIPO_NAO_SUPORTADO: ");
  }, 60_000);
});

describe.skipIf(!hasPrivateFixtures)("CLI danfy (fixtures privadas)", () => {
  it("NFS-e real -> PDF de 1 página ao lado da entrada; imprime o caminho", async () => {
    const nota = listPrivateNfse()[0]!;
    const dir = tempDir();
    const xml = join(dir, "nota.xml");
    writeFileSync(xml, nota.xml);
    const r = await danfy("render", xml);
    expect(r.status, r.stdout).toBe(0);
    const pdf = join(dir, "nota.pdf");
    expect(r.stdout).toBe(pdf);
    expect((await PDFDocument.load(readFileSync(pdf))).getPageCount()).toBe(1);
  });

  it("-o, --evento e --canhoto", async () => {
    const nota = listPrivateNfse().find((n) => n.evento !== undefined)!;
    const dir = tempDir();
    writeFileSync(join(dir, "nota.xml"), nota.xml);
    writeFileSync(join(dir, "evento.xml"), nota.evento!);
    const saida = join(dir, "saida.pdf");
    const r = await danfy("render", join(dir, "nota.xml"), "--evento", join(dir, "evento.xml"), "--canhoto", "-o", saida);
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toBe(saida);
    expect((await PDFDocument.load(readFileSync(saida))).getPageCount()).toBe(1);
    expect(existsSync(join(dir, "nota.pdf"))).toBe(false);
  });

  it("falha ao gravar a saída -> ERRO_INTERNO com dica, sem conteúdo do XML", async () => {
    const nota = listPrivateNfse()[0]!;
    const dir = tempDir();
    writeFileSync(join(dir, "nota.xml"), nota.xml);
    const saida = join(dir, "pasta");
    mkdirSync(saida); // gravar um arquivo sobre um diretório falha
    const r = await danfy("render", join(dir, "nota.xml"), "-o", saida);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe(
      `ERRO_INTERNO: Erro interno inesperado. Não foi possível gravar o arquivo de saída: ${saida}`,
    );
  });
});
