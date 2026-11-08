import { PDFDocument } from "pdf-lib";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import type { DanfseModel, DanfsePessoa } from "../src/documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "../src/layout/danfse-nt008-v1.02.js";
import { computeLayout, type PlacedBlock } from "../src/layout/flow.js";
import { drawDanfse, QR_TEXTO } from "../src/pdf/draw.js";
import { medidorArimo } from "../src/pdf/measure.js";
import { lineCm } from "../src/layout/fit.js";
import { alturaAreaServico, DESC_COD_TRIB_MAX_LINHAS } from "../src/layout/servico.js";
import { detectDocument } from "../src/detect.js";
import { loadXml } from "../src/xml/load.js";
import { hasPrivateFixtures, listPrivateNfse } from "./helpers/fixtures.js";
import { buildInfNFSe } from "./helpers/nfse-builder.js";
import { extractPdfText, renderPdfToPng, type PdfTextItem } from "./helpers/pdf-text.js";

const PT_PER_CM = 72 / 2.54;
const PAGE_H_PT = 841.89;

async function render(
  m: DanfseModel,
  situacao: "normal" | "cancelada" | "substituida" = "normal",
  canhoto = false,
): Promise<Uint8Array> {
  return drawDanfse(computeLayout(m, { canhoto }), m, situacao);
}

/** Como render(), mas com o medidor da Arimo (o caminho de produção: altura distribuída pela necessidade). */
async function renderMedido(m: DanfseModel, canhoto = false): Promise<{ pdf: Uint8Array; servico: PlacedBlock }> {
  const layout = computeLayout(m, { canhoto, medir: await medidorArimo() });
  return { pdf: await drawDanfse(layout, m, "normal"), servico: layout.blocks.find((b) => b.id === "servico")! };
}

const base = (o: Parameters<typeof buildInfNFSe>[0] = {}): DanfseModel => mapDanfse(buildInfNFSe(o));
const visible = (items: PdfTextItem[]) => items.filter((i) => i.str.trim() !== "");
/** BaseFont do pdf-lib: "Arimo-Bold-1234" (sufixo aleatório) ou com tag de subconjunto "ABCDEF+". */
const arimo = (fontName: string): string | null =>
  /^(?:[A-Z]{6}\+)?Arimo-(Regular|Bold)(?:-\d+)?$/.exec(fontName)?.[1] ?? null;
const load = (pdf: Uint8Array) => PDFDocument.load(pdf, { updateMetadata: false });

interface PaintOp {
  tipo: "fill" | "stroke" | "texto" | "imagem";
  /** cor de preenchimento (fill/texto) ou de traço (stroke) vigente, RGB 0–1 */
  cor: number[];
}

/** Sequência de operações de pintura da página 1, com a cor vigente (pilha em save/restore). */
async function paintOps(pdf: Uint8Array): Promise<PaintOp[]> {
  const doc = await getDocument({ data: pdf.slice(), verbosity: 0, isEvalSupported: false }).promise;
  try {
    const ops = await (await doc.getPage(1)).getOperatorList();
    const rgb = (a: unknown[]): number[] =>
      typeof a[0] === "string"
        ? [1, 3, 5].map((i) => parseInt((a[0] as string).slice(i, i + 2), 16) / 255)
        : [0, 1, 2].map((i) => Number(a[i] ?? 0) / 255);
    let estado = { fill: [0, 0, 0], stroke: [0, 0, 0] };
    const pilha: (typeof estado)[] = [];
    const out: PaintOp[] = [];
    ops.fnArray.forEach((fn, i) => {
      const args = (ops.argsArray[i] ?? []) as unknown[];
      if (fn === OPS.save) pilha.push({ ...estado });
      else if (fn === OPS.restore) estado = pilha.pop() ?? { fill: [0, 0, 0], stroke: [0, 0, 0] };
      else if (fn === OPS.setFillRGBColor) estado = { ...estado, fill: rgb(args) };
      else if (fn === OPS.setStrokeRGBColor) estado = { ...estado, stroke: rgb(args) };
      else if (fn === OPS.fill || fn === OPS.eoFill) out.push({ tipo: "fill", cor: estado.fill });
      else if (fn === OPS.stroke || fn === OPS.closeStroke) out.push({ tipo: "stroke", cor: estado.stroke });
      else if (fn === OPS.fillStroke || fn === OPS.eoFillStroke) out.push({ tipo: "fill", cor: estado.fill }, { tipo: "stroke", cor: estado.stroke });
      else if (fn === OPS.showText) out.push({ tipo: "texto", cor: estado.fill });
      else if (fn === OPS.paintImageXObject) out.push({ tipo: "imagem", cor: estado.fill });
    });
    return out;
  } finally {
    await doc.destroy();
  }
}

/** Textos legítimos em 6pt: rótulos 'campo', o texto do QR e as linhas de ambiente do cabeçalho. */
const SMALL_ALLOWED: string[] = [
  ...DANFSE_NT008_V102.blocks.flatMap((b) =>
    b.fields.filter((f) => f.labelStyle === "campo" && f.label !== null).map((f) => f.label!),
  ),
  QR_TEXTO,
];
const isAllowedSmall = (s: string): boolean => {
  const core = s.trim().replace(/\.\.\.$/, "");
  return (
    /^(Ambiente Gerador|Tipo de Ambiente): /.test(core) || SMALL_ALLOWED.some((a) => a.includes(core))
  );
};

/** Todo item de texto dentro da área útil (x 0,30–20,70 cm; linha de base y 0,30–29,40 cm) e ≥ 6pt. */
function expectInsideArea(items: PdfTextItem[], msg: (it: PdfTextItem, i: number) => string): void {
  items.forEach((it, i) => {
    const xCm = it.x / PT_PER_CM;
    const xEndCm = (it.x + (it.width ?? 0)) / PT_PER_CM;
    const yCm = (PAGE_H_PT - it.y) / PT_PER_CM;
    expect(xCm, msg(it, i)).toBeGreaterThanOrEqual(0.3);
    expect(xEndCm, msg(it, i)).toBeLessThanOrEqual(20.7);
    expect(yCm, msg(it, i)).toBeGreaterThanOrEqual(0.3);
    expect(yCm, msg(it, i)).toBeLessThanOrEqual(29.4);
    expect(it.size, msg(it, i)).toBeGreaterThanOrEqual(6 - 1e-6);
  });
}

/** Modelo de pior caso: todos os campos no maxChars, descrições e informações complementares no limite do XSD. */
function worstCase(): DanfseModel {
  const m = base();
  const pessoa = (): DanfsePessoa => ({ ...m.prestador });
  m.tomador = pessoa();
  m.destinatario = pessoa();
  m.destinatarioModo = "informado";
  m.intermediario = pessoa();
  m.issqnNaoSujeito = false;
  m.exibirPisCofins = true;
  const fill = (n: number) => "WMQ@ 0123456789 Ãéí".repeat(Math.ceil(n / 20)).slice(0, n);
  const rec = m as unknown as Record<string, unknown>;
  for (const b of DANFSE_NT008_V102.blocks) {
    for (const f of b.fields) {
      const n = f.maxChars ?? 30;
      const [owner, key] = f.id.split(".");
      if (key !== undefined) {
        const p = rec[owner!] as Record<string, string> | null;
        if (p) p[key] = fill(n);
      } else if (typeof rec[f.id] === "string" && f.id !== "chaveAcesso") {
        rec[f.id] = fill(n);
      }
    }
  }
  const url = `https://www.exemplo.gov.br/${"caminho-muito-longo/".repeat(15)}?q=${"x".repeat(80)}`;
  m.descCodTrib = "Tributação municipal Kz7 ".repeat(30).slice(0, 600);
  m.xDescServ = `${url} ${"Descrição do serviço prestado ".repeat(80)}`.slice(0, 2000);
  m.infoCompl = "Informação complementar extensa | ".repeat(70).slice(0, 2000);
  return m;
}

describe("drawDanfse", () => {
  it("1 página A4 com fontes Arimo, tamanhos mínimos e textos fixos", async () => {
    const m = base();
    const pdf = await render(m);
    const doc = await load(pdf);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 2);
    expect(height).toBeCloseTo(841.89, 2);
    expect(doc.getTitle()).toBe(`DANFSe ${m.chaveAcesso}`);
    expect(doc.getProducer()).toBe("Danfy");
    expect(doc.getCreator()).toBe("Danfy");

    const { text, items } = await extractPdfText(pdf);
    const vis = visible(items);
    expect(vis.length).toBeGreaterThan(50);
    for (const it of vis) expect(arimo(it.fontName)).not.toBeNull();
    for (const it of vis) expect(it.size).toBeGreaterThanOrEqual(6 - 1e-6);
    const small = vis.filter((it) => it.size < 7 - 1e-6);
    expect(small.length).toBeGreaterThan(0);
    for (const it of small) expect(isAllowedSmall(it.str), `6pt indevido: ${it.str}`).toBe(true);

    expect(text).toContain("DANFSe v2.0");
    expect(text).toContain("Documento Auxiliar da NFS-e");
    expect(text).toContain("CHAVE DE ACESSO DA NFS-E");
    expect(text).toContain(m.chaveAcesso);
    expect(text).toContain(m.totaisAproximados.slice(0, 30));
    expect(text).not.toContain("NFS-e SEM VALIDADE JURÍDICA");
    expect(text).not.toContain("CANCELADA");
    expect(text).not.toContain("SUBSTITUÍDA");
  });

  it("texto do QR em 3 linhas de 6pt, sem truncamento", async () => {
    const { items } = await extractPdfText(await render(base()));
    const qr = items.filter((i) => QR_TEXTO.includes(i.str.trim()) && i.str.trim().length > 10);
    expect(qr).toHaveLength(3);
    expect(qr.map((i) => i.str.trim()).join(" ")).toBe(QR_TEXTO);
    for (const i of qr) expect(i.size).toBeCloseTo(6, 3);
  });

  it("homologação (tpAmb = 2): aviso em vermelho, Bold 9pt", async () => {
    const m = base({ tpAmb: "2" });
    expect(m.homologacao).toBe(true);
    const { items } = await extractPdfText(await render(m));
    const aviso = items.find((i) => i.str === "NFS-e SEM VALIDADE JURÍDICA");
    expect(aviso).toBeDefined();
    expect(aviso!.color).toEqual([1, 0, 0]);
    expect(arimo(aviso!.fontName)).toBe("Bold");
    expect(aviso!.size).toBeCloseTo(9, 3);
    const titulo = items.find((i) => i.str === "DANFSe v2.0");
    expect(titulo!.color).toEqual([0, 0, 0]);
  });

  it("cancelada → marca d'água CANCELADA ≥ 50pt; substituída → SUBSTITUÍDA", async () => {
    const c = await extractPdfText(await render(base(), "cancelada"));
    const wm = c.items.find((i) => i.str === "CANCELADA");
    expect(wm).toBeDefined();
    expect(wm!.size).toBeGreaterThanOrEqual(50);
    expect(c.text).not.toContain("SUBSTITUÍDA");
    const s = await extractPdfText(await render(base(), "substituida"));
    expect(s.items.find((i) => i.str === "SUBSTITUÍDA")?.size).toBeGreaterThanOrEqual(50);
    expect(s.text).not.toContain("CANCELADA");
  });

  it("marca d'água 60pt cinza K35, primeiro texto do fluxo", async () => {
    const { items } = await extractPdfText(await render(base(), "cancelada"));
    const vis = visible(items);
    expect(vis[0]!.str).toBe("CANCELADA");
    expect(vis[0]!.size).toBeCloseTo(60, 3);
    for (const c of vis[0]!.color!) expect(c).toBeCloseTo(0.65, 2);
  });

  it("ordem de pintura: fundos cinza 5% → marca d'água → linhas → textos, imagem e QR", async () => {
    for (const sit of ["cancelada", "substituida"] as const) {
      const ops = await paintOps(await render(base({ tpAmb: "2" }), sit));
      const marca = ops.findIndex((o) => o.tipo === "texto" && o.cor[0]! > 0.6 && o.cor[0]! < 0.7);
      expect(marca, sit).toBeGreaterThan(0);
      const antes = ops.slice(0, marca);
      const depois = ops.slice(marca + 1);
      // antes: só fundos cinza 5% (nenhuma linha, texto, imagem ou QR)
      expect(antes.length).toBeGreaterThan(0);
      for (const o of antes) {
        expect(o.tipo, sit).toBe("fill");
        for (const c of o.cor) expect(c).toBeCloseTo(0.95, 2);
      }
      // depois: nenhum fundo cinza; as linhas (stroke) vêm antes de qualquer texto/imagem
      expect(depois.some((o) => o.tipo === "fill" && o.cor[0]! > 0.9)).toBe(false);
      const ultimaLinha = depois.map((o) => o.tipo).lastIndexOf("stroke");
      const primeiroConteudo = depois.findIndex((o) => o.tipo === "texto" || o.tipo === "imagem");
      expect(ultimaLinha).toBeGreaterThanOrEqual(0);
      expect(ultimaLinha).toBeLessThan(primeiroConteudo);
      expect(depois.filter((o) => o.tipo === "imagem")).toHaveLength(1); // logomarca
    }
  });

  it("linha de Totais Aproximados logo abaixo da última linha do infoCompl", async () => {
    const LH = 7 * 1.15; // entrelinha do conteúdo (pt)
    const totaisDe = (items: PdfTextItem[], m: DanfseModel) =>
      items.find((i) => i.str.startsWith(m.totaisAproximados.slice(0, 20)))!;

    // 1 linha de infoCompl → totais 1 entrelinha abaixo
    const m1 = base();
    m1.infoCompl = "Observação curta";
    const i1 = (await extractPdfText(await render(m1))).items;
    const info = i1.find((i) => i.str === "Observação curta")!;
    expect(info.y - totaisDe(i1, m1).y).toBeCloseTo(LH, 2);

    // várias linhas → totais logo abaixo da última
    const m2 = base();
    m2.infoCompl = "palavra ".repeat(120).trim();
    const i2 = (await extractPdfText(await render(m2))).items;
    const linhas = i2.filter((i) => i.str.startsWith("palavra"));
    expect(linhas.length).toBeGreaterThan(1);
    const ultima = Math.min(...linhas.map((i) => i.y));
    expect(ultima - totaisDe(i2, m2).y).toBeCloseTo(LH, 2);

    // infoCompl vazio ("-") → totais na primeira linha da caixa, sem "-" desenhado
    const m3 = base();
    m3.infoCompl = "-";
    const infoTop = computeLayout(m3, { canhoto: false })
      .blocks.find((b) => b.id === "infoCompl")!
      .fields.find((f) => f.id === "infoCompl")!.y;
    const pdf3 = await render(m3);
    const i3 = (await extractPdfText(pdf3)).items;
    const t3 = totaisDe(i3, m3);
    const topoCm = (PAGE_H_PT - t3.y) / PT_PER_CM - infoTop;
    expect(topoCm).toBeGreaterThan(0);
    expect(topoCm).toBeLessThan(0.05 + (7 * 1.15) / PT_PER_CM);
    const blocoInfo = i3.filter((i) => (PAGE_H_PT - i.y) / PT_PER_CM > infoTop && i.str.trim() === "-");
    expect(blocoInfo.filter((i) => (PAGE_H_PT - i.y) / PT_PER_CM < (PAGE_H_PT - t3.y) / PT_PER_CM + 0.3)).toEqual([]);
  });

  it("blocos suprimidos exibem o texto da Nota 2/3/4 em 7pt", async () => {
    const m = base();
    m.tomador = null;
    m.intermediario = null;
    m.destinatario = null;
    m.destinatarioModo = "nao_identificado";
    m.issqnNaoSujeito = true;
    const { items } = await extractPdfText(await render(m));
    for (const t of [
      "TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
      "DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
      "INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
      "TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN",
    ]) {
      const it = items.find((i) => i.str === t);
      expect(it, t).toBeDefined();
      expect(it!.size).toBeCloseTo(7, 3);
      expect(arimo(it!.fontName)).toBe("Regular");
    }
  });

  it("pior caso: 1 página e nenhum texto fora da área útil", async () => {
    const m = worstCase();
    for (const medido of [false, true]) {
      const { pdf, servico } = medido ? await renderMedido(m, true) : { pdf: await render(m, "normal", true), servico: null };
      const doc = await load(pdf);
      expect(doc.getPageCount()).toBe(1);
      const { items } = await extractPdfText(pdf);
      const vis = visible(items);
      expect(vis.length).toBeGreaterThan(100);
      expectInsideArea(vis, (it) => it.str);
      // sem supressões e com canhoto não há altura liberada: descCodTrib e a descrição longa ficam com uma linha
      // cada, truncadas com "..."; a linha de Totais Aproximados continua presente
      const desc = vis.filter((i) => i.str.startsWith("https://www.exemplo.gov.br/"));
      expect(desc).toHaveLength(1);
      expect(desc[0]!.str.endsWith("...")).toBe(true);
      const cod = deTexto(vis, m.descCodTrib);
      expect(cod).toHaveLength(1);
      expect(cod[0]!.str.endsWith("...")).toBe(true);
      expect(vis.some((i) => i.str.startsWith(m.totaisAproximados.slice(0, 20)))).toBe(true);
      if (servico) {
        // nenhum texto do serviço (descCodTrib e descrição) fora da área do bloco
        const doServico = deTexto(vis, m.descCodTrib).concat(deTexto(vis, m.xDescServ));
        expect(doServico.length).toBeGreaterThanOrEqual(2);
        for (const i of doServico) {
          expect(baseCm(i)).toBeGreaterThan(servico.y);
          expect(baseCm(i) + descCm(i)).toBeLessThanOrEqual(servico.y + servico.h + 1e-6);
        }
      }
    }
  });
});

/** Linha de base (cm, a partir do topo). */
const baseCm = (i: PdfTextItem): number => (PAGE_H_PT - i.y) / PT_PER_CM;
/** Descendente aproximado (cm) do item: 0,212 × tamanho (Arimo). */
const descCm = (i: PdfTextItem): number => (0.212 * i.size) / PT_PER_CM;
/** Itens de texto (7pt Regular) que são pedaços de `texto` (sem o "..." final): as linhas desenhadas de um campo. */
const deTexto = (items: PdfTextItem[], texto: string): PdfTextItem[] =>
  items.filter((i) => {
    const core = i.str.trim().replace(/\.\.\.$/, "").trim();
    return core.length >= 5 && Math.abs(i.size - 7) < 1e-3 && arimo(i.fontName) === "Regular" && texto.includes(core);
  });

describe("área de descrição do SERVIÇO PRESTADO (medidor = desenhador)", () => {
  const ROTULO = "Descrição do Serviço";
  const semPessoas = (): DanfseModel => {
    const m = base();
    m.tomador = null;
    m.destinatario = null;
    m.destinatarioModo = "nao_identificado";
    m.intermediario = null;
    return m;
  };
  /** Linhas do descCodTrib e da descrição, com as verificações comuns (1 página, dentro da área e do bloco). */
  async function partes(m: DanfseModel, canhoto = false) {
    const { pdf, servico } = await renderMedido(m, canhoto);
    expect((await load(pdf)).getPageCount()).toBe(1);
    const vis = visible((await extractPdfText(pdf)).items);
    expectInsideArea(vis, (it) => it.str);
    const rotulo = vis.find((i) => i.str === ROTULO)!;
    expect(rotulo).toBeDefined();
    const descCod = deTexto(vis, m.descCodTrib);
    const desc = deTexto(vis, m.xDescServ);
    for (const i of [...descCod, ...desc]) {
      expect(baseCm(i)).toBeGreaterThan(servico.y);
      expect(baseCm(i) + descCm(i)).toBeLessThanOrEqual(servico.y + servico.h + 1e-6);
    }
    for (const i of descCod) expect(i.y).toBeGreaterThan(rotulo.y);
    for (const i of desc) expect(i.y).toBeLessThan(rotulo.y);
    const doBloco = vis.filter((i) => baseCm(i) > servico.y && baseCm(i) <= servico.y + servico.h);
    return { descCod, desc, rotulo, doBloco };
  }
  const junta = (xs: PdfTextItem[]) =>
    [...xs].sort((a, b) => b.y - a.y).map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();

  it("descrição longa que cabe: desenhada inteira, sem '...', dentro do bloco", async () => {
    const m = semPessoas();
    m.xDescServ = "Manutenção preventiva e corretiva do equipamento, com troca de peças e testes. ".repeat(14).trim();
    const { desc, doBloco } = await partes(m);
    expect(desc.length).toBeGreaterThan(5);
    expect(junta(desc)).toBe(m.xDescServ);
    expect(doBloco.some((i) => i.str.endsWith("..."))).toBe(false);
  });

  it("descrição enorme com canhoto e nada suprimido: '...' na última linha, 1 página, nada fora da área", async () => {
    const m = worstCase();
    const { desc } = await partes(m, true);
    expect(desc.length).toBeGreaterThanOrEqual(1);
    expect(desc.at(-1)!.str.endsWith("...")).toBe(true);
  });

  it("área com exatamente a altura medida: o desenho cabe sem '...' (medidor e desenhador concordam)", async () => {
    const medir = await medidorArimo();
    const casos: [string, string][] = [
      ["Código curto", "Serviço de manutenção com troca de óleo, filtros e revisão geral. ".repeat(9).trim()],
      ["Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto e restauração; ".repeat(3).trim(), "WMQ@ largas ".repeat(60).trim()],
      ["c", "palavra-sem-espaco-".repeat(40)],
    ];
    for (const [cod, texto] of casos) {
      const m = base();
      m.descCodTrib = cod;
      m.xDescServ = texto;
      const layout = computeLayout(m, { canhoto: true });
      const serv = layout.blocks.find((b) => b.id === "servico")!;
      const d = serv.fields.find((f) => f.id === "descCodTrib")!;
      const x = serv.fields.find((f) => f.id === "xDescServ")!;
      const lc = lineCm(7);
      const linhas = Math.min(DESC_COD_TRIB_MAX_LINHAS, Math.round(medir(cod, d.w - 0.1, 7) / lc));
      const precisa = alturaAreaServico(linhas, medir(texto, x.w - 0.1, 7));
      // aumenta só a área (e o bloco) para exatamente a altura medida, arredondada para cima em 4 casas
      const extra = Math.ceil((precisa - (x.y + x.h - d.y)) * 1e4) / 1e4;
      x.h += extra;
      serv.h += extra;
      for (const b of layout.blocks) if (b.y > serv.y) {
        b.y += extra;
        for (const f of b.fields) f.y += extra;
      }
      const vis = visible((await extractPdfText(await drawDanfse(layout, m, "normal"))).items);
      const linhasCod = cod.length >= 5 ? deTexto(vis, cod) : [];
      const linhasDesc = deTexto(vis, texto);
      const semEspaco = (t: string) => t.replace(/\s+/g, "");
      expect(semEspaco(junta(linhasDesc))).toBe(semEspaco(texto)); // a palavra longa é quebrada sem espaço
      expect(linhasDesc.length).toBeGreaterThan(3);
      expect(linhasDesc.some((i) => i.str.endsWith("..."))).toBe(false);
      if (cod.length >= 5) expect(junta(linhasCod)).toBe(cod);
      for (const i of linhasDesc) expect(baseCm(i) + descCm(i)).toBeLessThanOrEqual(serv.y + serv.h + 1e-6);
    }
  });

  it("descCodTrib maior que uma linha quebra (até 3 linhas) sem '...' quando cabe", async () => {
    const m = semPessoas();
    m.descCodTrib = "Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto e restauração; ".repeat(3).trim();
    const { descCod, rotulo } = await partes(m);
    expect(descCod.length).toBeGreaterThan(1);
    expect(descCod.length).toBeLessThanOrEqual(3);
    expect(junta(descCod)).toBe(m.descCodTrib);
    // o rótulo começa logo abaixo da última linha do descCodTrib (PAD + 1 linha de 7pt)
    const ultima = Math.min(...descCod.map((i) => i.y));
    expect(ultima - rotulo.y).toBeLessThan(7 * 1.15 + 0.05 * PT_PER_CM + 1);

    m.descCodTrib = "Descrição de tributação municipal muito extensa ".repeat(13).trim(); // > 3 linhas
    const r2 = await partes(m);
    expect(r2.descCod).toHaveLength(3);
    expect(r2.descCod.at(-1)!.str.endsWith("...")).toBe(true);
  });
});

// Fixtures reais: as mensagens de falha citam só o índice do item, nunca o conteúdo.
describe.skipIf(!hasPrivateFixtures)("drawDanfse (fixtures privadas)", () => {
  it("cada NFS-e real gera 1 página com todo o texto dentro da área útil", async () => {
    const notas = listPrivateNfse();
    expect(notas.length).toBeGreaterThan(0);
    for (const [n, nota] of notas.entries()) {
      const m = mapDanfse(detectDocument(loadXml(nota.xml, { maxBytes: 1_048_576 })).infNFSe);
      for (const canhoto of [false, true]) {
        const pdf = await render(m, "normal", canhoto);
        expect((await load(pdf)).getPageCount()).toBe(1);
        const vis = visible((await extractPdfText(pdf)).items);
        for (const it of vis) expect(arimo(it.fontName), `nota ${n}`).not.toBeNull();
        expectInsideArea(vis, (_it, i) => `nota ${n}, item ${i}`);
      }
    }
  });
});

describe("renderPdfToPng", () => {
  it("devolve um PNG", async () => {
    const png = await renderPdfToPng(await render(base()), 72);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.length).toBeGreaterThan(1000);
  });
});
