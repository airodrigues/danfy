// Relatório visual (inspeção humana, não é teste): para cada NFS-e de fixtures-private/, rasteriza a 150 dpi o
// nosso DANFSe (render com assinatura real; evento, se houver) e o PDF oficial, calcula o diff com pixelmatch e
// grava .superpowers/visual-report/index.html (fora do git: contém dados reais). Uso: pnpm visual-report

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { render } from "../src/index.js";
import { hasPrivateFixtures, listPrivateNfse } from "../test/helpers/fixtures.js";
import { renderPdfToPng } from "../test/helpers/pdf-text.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const OUT = join(REPO, ".superpowers", "visual-report");

/** Copia a imagem para uma tela branca de largura × altura (pixelmatch exige dimensões iguais). */
function emTela(png: PNG, largura: number, altura: number): PNG {
  if (png.width === largura && png.height === altura) return png;
  const tela = new PNG({ width: largura, height: altura });
  tela.data.fill(255);
  PNG.bitblt(png, tela, 0, 0, png.width, png.height, 0, 0);
  return tela;
}

interface Linha {
  rotulo: string;
  nosso: string;
  oficial?: string;
  diff?: string;
  pct?: number;
  dims?: string;
}

async function main(): Promise<number> {
  if (!hasPrivateFixtures) {
    console.error("fixtures-private/ ausente: nada a comparar");
    return 1;
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const linhas: Linha[] = [];
  const notas = listPrivateNfse();
  for (const [i, nota] of notas.entries()) {
    const id = `nota-${i + 1}`;
    const amb = /<tpAmb>1<\/tpAmb>/.test(nota.xml) ? "produção" : "homologação";
    const rotulo = `${id} (${amb}${nota.evento ? ", com evento" : ""})`;
    // Os PDFs oficiais trazem o canhoto: o nosso também, para comparar a mesma página.
    const r = await render({ xml: nota.xml, eventoXml: nota.evento, options: { canhoto: true } });
    const nossoBuf = await renderPdfToPng(r.pdf, 150);
    writeFileSync(join(OUT, `${id}-nosso.png`), nossoBuf);
    const linha: Linha = { rotulo, nosso: `${id}-nosso.png` };
    if (nota.officialPdf) {
      const oficialBuf = await renderPdfToPng(nota.officialPdf, 150);
      writeFileSync(join(OUT, `${id}-oficial.png`), oficialBuf);
      const a = PNG.sync.read(nossoBuf);
      const b = PNG.sync.read(oficialBuf);
      const w = Math.max(a.width, b.width);
      const h = Math.max(a.height, b.height);
      const diff = new PNG({ width: w, height: h });
      const n = pixelmatch(emTela(a, w, h).data, emTela(b, w, h).data, diff.data, w, h, { threshold: 0.1 });
      writeFileSync(join(OUT, `${id}-diff.png`), PNG.sync.write(diff));
      linha.oficial = `${id}-oficial.png`;
      linha.diff = `${id}-diff.png`;
      linha.pct = (100 * n) / (w * h);
      linha.dims = `nosso ${a.width}×${a.height}, oficial ${b.width}×${b.height}`;
    }
    linhas.push(linha);
    console.log(`${rotulo}: ${linha.pct === undefined ? "sem PDF oficial" : `${linha.pct.toFixed(2)}% de pixels diferentes`}`);
  }

  const img = (src?: string): string => (src ? `<a href="${src}"><img src="${src}" loading="lazy"></a>` : "<p>—</p>");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Danfy — relatório visual</title>
<style>body{font-family:system-ui,sans-serif;margin:16px}section{margin-bottom:32px}
.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}img{width:100%;border:1px solid #ccc}h3{margin:4px 0}</style>
</head><body><h1>Danfy — nosso DANFSe × PDF oficial (150 dpi)</h1>
<p>Gerado em ${new Date().toISOString()}. Contém dados reais: não versionar nem compartilhar.</p>
${linhas
  .map(
    (l) => `<section><h2>${l.rotulo} — ${l.pct === undefined ? "sem PDF oficial" : `${l.pct.toFixed(2)}% de pixels diferentes`}</h2>
<p>${l.dims ?? ""}</p><div class="g"><div><h3>Nosso</h3>${img(l.nosso)}</div><div><h3>Oficial</h3>${img(l.oficial)}</div><div><h3>Diff</h3>${img(l.diff)}</div></div></section>`,
  )
  .join("\n")}
</body></html>`;
  writeFileSync(join(OUT, "index.html"), html);
  console.log(join(OUT, "index.html"));
  return 0;
}

process.exitCode = await main();
