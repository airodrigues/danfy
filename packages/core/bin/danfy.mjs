#!/usr/bin/env node
// Launcher do CLI `danfy`, executável de qualquer pasta: registra o tsx resolvido a partir DESTE pacote
// (não do diretório atual) e chama main() de src/cli.ts. Enquanto o pacote não tem build, o tsx é necessário.
import { createRequire } from "node:module";
import process from "node:process";
import { pathToFileURL, URL } from "node:url";

const require = createRequire(import.meta.url);
const { register } = await import(pathToFileURL(require.resolve("tsx/esm/api")).href);
register();
const { main } = await import(new URL("../src/cli.ts", import.meta.url).href);
process.exitCode = await main(process.argv.slice(2));
