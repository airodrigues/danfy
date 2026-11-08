// Uso:
//   tsx scripts/anonymize-fixture.ts <entrada.xml> <saida.xml> [<entrada2.xml> <saida2.xml> ...]
//   tsx scripts/anonymize-fixture.ts --todas     (fixtures-private/ -> test/fixtures/anon/, nomes fixos)
//
// Pares na mesma execução compartilham o mapeamento (a nota e seu evento recebem a mesma chave fictícia).
// Após gravar, verifica vazamento: qualquer valor original não estrutural presente na saída aborta com
// código 1, listando apenas os NOMES dos elementos/atributos (nunca os valores).

import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listPrivateNfse } from "../test/helpers/fixtures.js";
import { Anonimizador, planoFixtures, valoresSensiveis, vazamentos } from "./anonymize-lib.js";

const ANON_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "test", "fixtures", "anon");

function main(args: string[]): number {
  let pares: { xml: string; saida: string; rotulo: string }[];
  if (args.length === 1 && args[0] === "--todas") {
    pares = planoFixtures(listPrivateNfse()).map((p) => ({ xml: p.xml, saida: join(ANON_DIR, p.nome), rotulo: p.nome }));
  } else if (args.length >= 2 && args.length % 2 === 0) {
    pares = [];
    for (let i = 0; i < args.length; i += 2) {
      pares.push({ xml: readFileSync(args[i]!, "utf8"), saida: args[i + 1]!, rotulo: basename(args[i + 1]!) });
    }
  } else {
    console.error("uso: anonymize-fixture <entrada.xml> <saida.xml> [...pares] | --todas");
    return 2;
  }

  const anon = new Anonimizador();
  let falhou = false;
  for (const { xml, saida, rotulo } of pares) {
    const sensiveis = valoresSensiveis(xml);
    if (sensiveis.length === 0) {
      // Verificação vazia não prova nada: entrada sem nenhum valor a proteger é suspeita.
      console.error(`nenhum valor sensível coletado em ${rotulo}: verificação de vazamento seria vazia`);
      falhou = true;
      continue;
    }
    writeFileSync(saida, anon.anonimizar(xml), "utf8");
    const gravado = readFileSync(saida, "utf8");
    const nomes = vazamentos(sensiveis, gravado);
    if (nomes.length > 0) {
      console.error(`VAZAMENTO em ${rotulo}: ${nomes.join(", ")}`);
      falhou = true;
    } else {
      console.log(`ok: ${rotulo}`);
    }
  }
  return falhou ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
