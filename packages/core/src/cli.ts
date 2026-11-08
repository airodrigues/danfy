// CLI: danfy render <xml> [--evento <xml>] [--situacao normal|cancelada|substituida] [--canhoto] [-o saida.pdf]
// Sucesso: grava o PDF, imprime o caminho e sai com 0. Erro: imprime `codigo: mensagem` (pt-BR) e sai com 1.
// Nunca imprime conteúdo do XML.

import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DanfyError, mensagem } from "./errors.js";
import type { Situacao } from "./pdf/draw.js";
import { render } from "./render.js";

const USO = "uso: danfy render <xml> [--evento <xml>] [--situacao normal|cancelada|substituida] [--canhoto] [-o saida.pdf]";
const SITUACOES: readonly Situacao[] = ["normal", "cancelada", "substituida"];

class ErroUso extends Error {}

interface Argumentos {
  xml: string;
  evento?: string;
  situacao: Situacao;
  canhoto: boolean;
  saida: string;
}

function lerArgumentos(argv: string[]): Argumentos {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        evento: { type: "string" },
        situacao: { type: "string", default: "normal" },
        canhoto: { type: "boolean", default: false },
        o: { type: "string", short: "o" },
      },
    });
  } catch {
    throw new ErroUso();
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 2 || positionals[0] !== "render") throw new ErroUso();
  const situacao = values.situacao as Situacao;
  if (!SITUACOES.includes(situacao)) throw new ErroUso();
  const xml = resolve(positionals[1]!);
  const saida = values.o !== undefined ? resolve(values.o) : join(dirname(xml), `${basename(xml, extname(xml))}.pdf`);
  return { xml, evento: values.evento !== undefined ? resolve(values.evento) : undefined, situacao, canhoto: values.canhoto, saida };
}

function ler(caminho: string): Uint8Array {
  try {
    return readFileSync(caminho);
  } catch {
    throw new ErroUso(`erro: não foi possível ler o arquivo ${caminho}`);
  }
}

/** Saídas do CLI (injetáveis nos testes). */
export interface CliIo {
  out: (linha: string) => void;
  err: (linha: string) => void;
}

const IO_PADRAO: CliIo = { out: (l) => console.log(l), err: (l) => console.error(l) };

export async function main(argv: string[], io: CliIo = IO_PADRAO): Promise<number> {
  try {
    const a = lerArgumentos(argv);
    const r = await render({
      xml: ler(a.xml),
      eventoXml: a.evento !== undefined ? ler(a.evento) : undefined,
      options: { situacao: a.situacao, canhoto: a.canhoto },
    });
    try {
      writeFileSync(a.saida, r.pdf);
    } catch {
      io.out(`ERRO_INTERNO: ${mensagem("ERRO_INTERNO", "pt-BR")} Não foi possível gravar o arquivo de saída: ${a.saida}`);
      return 1;
    }
    io.out(a.saida);
    return 0;
  } catch (e) {
    if (e instanceof ErroUso) {
      io.err(e.message || USO);
      return 1;
    }
    const codigo = e instanceof DanfyError ? e.codigo : "ERRO_INTERNO";
    const detalhes = e instanceof DanfyError ? e.detalhes : undefined;
    io.out(`${codigo}: ${mensagem(codigo, "pt-BR", detalhes)}`);
    return 1;
  }
}

/** Executado diretamente (`tsx src/cli.ts ...`)? O launcher `bin/danfy.mjs` importa e chama `main` ele mesmo. */
function executadoDiretamente(): boolean {
  const entrada = process.argv[1];
  if (!entrada) return false;
  const norm = (p: string): string => (process.platform === "win32" ? p.toLowerCase() : p);
  return norm(resolve(entrada)) === norm(fileURLToPath(import.meta.url));
}

if (executadoDiretamente()) process.exitCode = await main(process.argv.slice(2));
