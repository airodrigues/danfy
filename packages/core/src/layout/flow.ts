import type { DanfseModel } from "../documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "./danfse-nt008-v1.02.js";
import { FONT_MIN, lineCm, PAD } from "./fit.js";
import { alturaAreaServico, DESC_COD_TRIB_MAX_LINHAS, type Medidor, SERVICO_VALOR_PT } from "./servico.js";
import type { BlockId, BlockSpec, FieldSpec } from "./spec.js";

export type { Medidor } from "./servico.js";

/**
 * Motor de fluxo da NT-008 (item 2.3): aplica as supressões e redistribui a altura liberada entre as duas áreas
 * crescíveis (xDescServ e infoCompl) — pela necessidade medida quando há medidor (ver `distribuir`).
 * A linha de "Totais Aproximados" NÃO é um campo: a Tarefa 13 a desenha na base da caixa do campo
 * infoCompl, portanto o motor não a modela.
 */
export type PlacedField = Omit<FieldSpec, "value"> & { text: string; y: number };

export interface PlacedBlock {
  id: BlockId;
  y: number;
  h: number;
  mode: "normal" | "suprimido";
  texto?: string;
  fields: PlacedField[];
}

export interface PlacedPage {
  blocks: PlacedBlock[];
}

const SUPPRESSED_H = 0.32;
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
/** Arredonda para cima em 4 casas: uma necessidade medida nunca é atendida com menos do que precisa. */
const ceil4 = (n: number): number => Math.ceil(n * 1e4 - 1e-6) / 1e4;

function suppressionText(b: BlockSpec, m: DanfseModel): string | null {
  switch (b.suppressible) {
    case "nota2":
      if (b.id === "tomador" && m.tomador === null) return "TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e";
      if (b.id === "intermediario" && m.intermediario === null) return "INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e";
      return null;
    case "nota3":
      if (m.destinatarioModo === "proprio_tomador") return "O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO";
      if (m.destinatarioModo === "nao_identificado") return "DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e";
      return null;
    case "nota4":
      return m.issqnNaoSujeito ? "TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN" : null;
    default:
      return null;
  }
}

interface Plan {
  spec: BlockSpec;
  texto: string | null;
  /** índices de linha removidos. */
  removed: Set<number>;
  /** altura de cada linha (por índice). */
  rowH: number[];
  /** altura liberada por este bloco. */
  freed: number;
}

function plan(spec: BlockSpec, m: DanfseModel, canhoto: boolean): Plan | null {
  if (spec.id === "canhoto" && !canhoto) {
    return { spec, texto: null, removed: new Set(), rowH: [], freed: spec.h };
  }
  const texto = suppressionText(spec, m);
  if (texto !== null) return { spec, texto, removed: new Set(), rowH: [], freed: r4(spec.h - SUPPRESSED_H) };

  const rowY = spec.rows.map((idx) => Math.min(...idx.map((i) => spec.fields[i]!.y)));
  const end = spec.y + spec.h;
  const rowH = rowY.map((y, i) => r4((i + 1 < rowY.length ? rowY[i + 1]! : end) - y));
  const removed = new Set<number>();
  for (const [k, kind] of Object.entries(spec.rowSuppressible ?? {})) {
    const i = Number(k);
    if (i === 0) continue; // a 1ª linha divide o y com o título do bloco
    const idx = spec.rows[i];
    if (!idx) continue;
    if (kind === "nota5-row" && idx.every((fi) => ["", "-"].includes(spec.fields[fi]!.value(m)))) removed.add(i);
    else if (kind === "nota6-row" && !m.exibirPisCofins) removed.add(i);
    // 'nota1-row' é opcional na NT: nunca removida por padrão.
  }
  let freed = 0;
  for (const i of removed) freed += rowH[i]!;
  return { spec, texto: null, removed, rowH, freed: r4(freed) };
}

const specField = (block: BlockId, id: string): FieldSpec =>
  DANFSE_NT008_V102.blocks.find((b) => b.id === block)!.fields.find((f) => f.id === id)!;

/**
 * Altura extra (cm, ≥ 0) de que cada área crescível precisa além da altura-base do layout:
 *  - desc: área descCodTrib + xDescServ do SERVIÇO PRESTADO (descCodTrib com até 3 linhas, rótulo e xDescServ inteira);
 *  - info: INFORMAÇÕES COMPLEMENTARES (texto inteiro + a linha reservada de Totais Aproximados).
 */
function necessidades(m: DanfseModel, medir: Medidor): { desc: number; info: number } {
  const d = specField("servico", "descCodTrib");
  const x = specField("servico", "xDescServ");
  const lc = lineCm(SERVICO_VALOR_PT);
  const linhasDesc = Math.min(DESC_COD_TRIB_MAX_LINHAS, Math.round(medir(m.descCodTrib, d.w - 2 * PAD, SERVICO_VALOR_PT) / lc));
  const precisaDesc = alturaAreaServico(Math.max(1, linhasDesc), medir(m.xDescServ, x.w - 2 * PAD, SERVICO_VALOR_PT));
  const baseDesc = x.y + x.h - d.y;

  const i = specField("infoCompl", "infoCompl");
  const texto = m.infoCompl === "-" ? "" : m.infoCompl;
  const pt = FONT_MIN.conteudo;
  const precisaInfo = PAD + (texto ? medir(texto, i.w - 2 * PAD, pt) : 0) + lineCm(pt);
  return { desc: Math.max(0, ceil4(precisaDesc - baseDesc)), info: Math.max(0, ceil4(precisaInfo - i.h)) };
}

/**
 * Distribui a altura liberada (`freed`) entre a área de descrição do serviço e as informações complementares.
 *  - sem medidor: metade para cada (comportamento original);
 *  - com medidor, se as duas necessidades cabem: cada área recebe a sua e a SOBRA vai para a descrição do serviço
 *    (é ela que absorve o espaço em branco);
 *  - se não cabem: divide `freed` na proporção das necessidades.
 * Arredondado em 4 casas, com soma exata (growInfo = freed − growServ).
 */
function distribuir(freed: number, m: DanfseModel, medir: Medidor | undefined): { serv: number; info: number } {
  if (!medir) {
    const serv = r4(freed / 2);
    return { serv, info: r4(freed - serv) };
  }
  const need = necessidades(m, medir);
  if (need.desc + need.info <= freed) return { serv: r4(freed - need.info), info: need.info };
  const serv = r4((freed * need.desc) / (need.desc + need.info));
  return { serv, info: r4(freed - serv) };
}

export interface LayoutOptions {
  canhoto: boolean;
  /**
   * Medidor de texto (altura em cm). Com ele, a altura liberada é distribuída pela necessidade medida das áreas
   * crescíveis (ver `distribuir`); sem ele, metade para cada. `render()` passa um baseado em fitText + Arimo Regular.
   */
  medir?: Medidor;
}

export function computeLayout(model: DanfseModel, opts: LayoutOptions): PlacedPage {
  const plans = DANFSE_NT008_V102.blocks
    .map((b) => plan(b, model, opts.canhoto))
    .filter((p): p is Plan => p !== null);
  const freed = r4(plans.reduce((s, p) => s + p.freed, 0));
  const { serv: growServ, info: growInfo } = distribuir(freed, model, opts.medir);

  const blocks: PlacedBlock[] = [];
  let offset = 0; // deslocamento vertical acumulado dos blocos seguintes
  for (const p of plans) {
    const { spec } = p;
    if (spec.id === "canhoto" && !opts.canhoto) {
      offset = r4(offset - p.freed);
      continue;
    }
    const y = r4(spec.y + offset);
    if (p.texto !== null) {
      blocks.push({ id: spec.id, y, h: SUPPRESSED_H, mode: "suprimido", texto: p.texto, fields: [] });
      offset = r4(offset - p.freed);
      continue;
    }
    const grow = spec.id === "servico" ? growServ : spec.id === "infoCompl" ? growInfo : 0;
    const fields: PlacedField[] = [];
    spec.rows.forEach((idx, ri) => {
      if (p.removed.has(ri)) return;
      let up = 0;
      for (const i of p.removed) if (i < ri) up += p.rowH[i]!;
      for (const fi of idx) {
        const { value, ...rest } = spec.fields[fi]!;
        fields.push({
          ...rest,
          text: value(model),
          y: r4(rest.y + offset - up),
          h: rest.growable ? r4(rest.h + grow) : rest.h,
        });
      }
    });
    const h = r4(spec.h - p.freed + grow);
    blocks.push({ id: spec.id, y, h, mode: "normal", fields });
    offset = r4(offset - p.freed + grow);
  }
  return { blocks };
}
