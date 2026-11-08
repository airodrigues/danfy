import type { DanfseModel } from "../documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "./danfse-nt008-v1.02.js";
import type { BlockId, BlockSpec, FieldSpec } from "./spec.js";

/**
 * Motor de fluxo da NT-008 (item 2.3): aplica as supressões e redistribui a altura liberada.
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

export function computeLayout(model: DanfseModel, opts: { canhoto: boolean }): PlacedPage {
  const plans = DANFSE_NT008_V102.blocks
    .map((b) => plan(b, model, opts.canhoto))
    .filter((p): p is Plan => p !== null);
  const freed = r4(plans.reduce((s, p) => s + p.freed, 0));
  const growServ = r4(freed / 2);
  const growInfo = r4(freed - growServ);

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
