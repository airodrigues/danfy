import { describe, expect, it } from "vitest";
import { mapDanfse } from "../src/documents/danfse/map.js";
import type { DanfseModel, DestinatarioModo } from "../src/documents/danfse/model.js";
import { DANFSE_NT008_V102 } from "../src/layout/danfse-nt008-v1.02.js";
import { lineCm } from "../src/layout/fit.js";
import { computeLayout, type Medidor, type PlacedBlock } from "../src/layout/flow.js";
import { buildInfNFSe } from "./helpers/nfse-builder.js";

const base = (): DanfseModel => mapDanfse(buildInfNFSe());
const full = (): DanfseModel => {
  const m = base();
  const p = m.tomador ?? m.prestador;
  m.tomador = { ...p };
  m.destinatario = { ...p };
  m.destinatarioModo = "informado";
  m.intermediario = { ...p };
  m.issqnNaoSujeito = false;
  m.exibirPisCofins = true;
  // preenche todos os campos para nada ser removido pela Nota 5
  for (const k of Object.keys(m) as (keyof DanfseModel)[]) {
    if (m[k] === "-" || m[k] === "") (m as unknown as Record<string, unknown>)[k] = "x";
  }
  return m;
};
const blk = (p: { blocks: PlacedBlock[] }, id: string) => p.blocks.find((b) => b.id === id)!;
const fld = (b: PlacedBlock, id: string) => b.fields.find((f) => f.id === id)!;
const r = (n: number) => Math.round(n * 1e4) / 1e4;

describe("computeLayout", () => {
  it("modelo completo com canhoto reproduz a especificação", () => {
    const page = computeLayout(full(), { canhoto: true });
    expect(page.blocks.map((b) => b.id)).toEqual(DANFSE_NT008_V102.blocks.map((b) => b.id));
    for (const spec of DANFSE_NT008_V102.blocks) {
      const b = blk(page, spec.id);
      expect(b.mode).toBe("normal");
      expect(b.y).toBe(spec.y);
      expect(b.h).toBe(spec.h);
      expect(b.fields.map((f) => [f.id, f.y, f.h])).toEqual(spec.fields.map((f) => [f.id, f.y, f.h]));
    }
  });

  it("sem tomador, destinatário e intermediário: 3 linhas de 0.32 e a redução vai para xDescServ e infoCompl", () => {
    const m = full();
    m.tomador = null;
    m.destinatario = null;
    m.destinatarioModo = "nao_identificado";
    m.intermediario = null;
    const page = computeLayout(m, { canhoto: true });
    const texts = ["tomador", "destinatario", "intermediario"].map((id) => {
      const b = blk(page, id);
      expect(b.mode).toBe("suprimido");
      expect(b.h).toBe(0.32);
      expect(b.fields).toEqual([]);
      return b.texto;
    });
    expect(texts).toEqual([
      "TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
      "DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
      "INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e",
    ]);
    const freed = r(3 * (1.94 - 0.32));
    const sx = DANFSE_NT008_V102.blocks.find((b) => b.id === "servico")!.fields.find((f) => f.id === "xDescServ")!;
    const si = DANFSE_NT008_V102.blocks.find((b) => b.id === "infoCompl")!.fields[0]!;
    const gServ = r(fld(blk(page, "servico"), "xDescServ").h - sx.h);
    const gInfo = r(fld(blk(page, "infoCompl"), "infoCompl").h - si.h);
    expect(r(gServ + gInfo)).toBe(freed);
    // sem medidor: metade para cada (comportamento original)
    expect(gServ).toBe(r(freed / 2));
  });

  it("textos de proprio_tomador e issqnNaoSujeito", () => {
    const m = full();
    m.destinatarioModo = "proprio_tomador";
    m.destinatario = null;
    m.issqnNaoSujeito = true;
    const page = computeLayout(m, { canhoto: true });
    expect(blk(page, "destinatario").texto).toBe("O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO");
    expect(blk(page, "issqn").texto).toBe("TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN");
    expect(blk(page, "issqn").h).toBe(0.32);
  });

  it("canhoto desligado remove o bloco e redistribui 0.67", () => {
    const page = computeLayout(full(), { canhoto: false });
    expect(page.blocks.some((b) => b.id === "canhoto")).toBe(false);
    const i = blk(page, "infoCompl");
    expect(r(i.y + i.h)).toBe(28.77);
  });

  it("linhas da Nota 5 vazias e Nota 6 são removidas e os campos seguintes sobem", () => {
    const m = full();
    for (const k of ["regEspTrib", "tpImunidade", "tpSusp", "nProcesso", "tpBM", "calcBM", "totDedRed", "vDescIncondISSQN"] as const) m[k] = "-";
    m.exibirPisCofins = false;
    const page = computeLayout(m, { canhoto: true });
    const iss = blk(page, "issqn");
    expect(iss.fields.some((f) => f.id === "calcBM")).toBe(false);
    expect(iss.fields.some((f) => f.id === "regEspTrib")).toBe(false);
    expect(fld(iss, "vBC").y).toBe(r(iss.y + (16.37 - 14.43) - (0.65 + 0.64)));
    expect(iss.h).toBe(r(2.59 - 1.29));
    const fed = blk(page, "federal");
    expect(fed.fields.some((f) => f.id === "vPis")).toBe(false);
    expect(fed.h).toBe(r(1.3 - 0.65));
  });

  it("combinações: nunca excede 29.40 nem sobrepõe", () => {
    const dest: DestinatarioModo[] = ["informado", "proprio_tomador", "nao_identificado"];
    for (const tom of [true, false])
      for (const dm of dest)
        for (const inter of [true, false])
          for (const nao of [true, false])
            for (const n5 of [true, false])
              for (const pc of [true, false])
                for (const canhoto of [true, false]) {
                  const m = full();
                  if (!tom) m.tomador = null;
                  m.destinatarioModo = dm;
                  if (dm !== "informado") m.destinatario = null;
                  if (!inter) m.intermediario = null;
                  m.issqnNaoSujeito = nao;
                  if (n5) for (const k of ["tpBM", "calcBM", "totDedRed", "vDescIncondISSQN", "vBC", "pAliqAplic", "tpRetISSQN", "vISSQN"] as const) m[k] = "-";
                  m.exibirPisCofins = pc;
                  const page = computeLayout(m, { canhoto });
                  const last = page.blocks[page.blocks.length - 1]!;
                  expect(last.y + last.h).toBeLessThanOrEqual(29.4);
                  for (let i = 1; i < page.blocks.length; i++) {
                    const a = page.blocks[i - 1]!;
                    expect(page.blocks[i]!.y).toBeGreaterThanOrEqual(r(a.y + a.h) - 1e-9);
                  }
                  for (const b of page.blocks)
                    for (const f of b.fields) {
                      expect(f.y).toBeGreaterThanOrEqual(b.y - 1e-9);
                      expect(f.y + f.h).toBeLessThanOrEqual(b.y + b.h + 1e-9);
                    }
                }
  });
});

describe("computeLayout com medidor (altura liberada distribuída pela necessidade medida)", () => {
  /** Medidor sintético: 10 caracteres por cm de largura (203 por linha em 20,30 cm), no mínimo 1 linha. */
  const medir: Medidor = (t, w, pt) => Math.max(1, Math.ceil(t.length / Math.round(w * 10))) * lineCm(pt);
  const lc = lineCm(7);
  const semPessoas = (): DanfseModel => {
    const m = full();
    m.tomador = null;
    m.destinatario = null;
    m.destinatarioModo = "nao_identificado";
    m.intermediario = null;
    return m;
  };
  const freedSemPessoas = r(3 * (1.94 - 0.32));
  const cresc = (page: { blocks: PlacedBlock[] }) => {
    const sx = DANFSE_NT008_V102.blocks.find((b) => b.id === "servico")!.fields.find((f) => f.id === "xDescServ")!;
    const si = DANFSE_NT008_V102.blocks.find((b) => b.id === "infoCompl")!.fields[0]!;
    return {
      serv: r(fld(blk(page, "servico"), "xDescServ").h - sx.h),
      info: r(fld(blk(page, "infoCompl"), "infoCompl").h - si.h),
    };
  };

  it("descrição longa + infoCompl curto: a descrição cresce mais e fica com toda a sobra", () => {
    const m = semPessoas();
    m.xDescServ = "d".repeat(203 * 6); // 6 linhas a 203 caracteres por linha (20,30 cm × 10)
    m.infoCompl = "curta";
    const page = computeLayout(m, { canhoto: true, medir });
    const g = cresc(page);
    expect(r(g.serv + g.info)).toBe(freedSemPessoas);
    expect(g.info).toBe(0); // 1 linha + Totais cabem nos 5,42 cm de base
    expect(g.serv).toBe(freedSemPessoas);
    expect(g.serv).toBeGreaterThan(g.info);
  });

  it("as duas necessidades cabem: cada uma recebe a sua e a sobra vai para a descrição", () => {
    const m = semPessoas();
    m.xDescServ = "curta";
    m.infoCompl = "i".repeat(203 * 20); // 20 linhas: PAD + 20 lc + lc − 5,42
    const needInfo = Math.ceil((0.05 + 21 * lc - 5.42) * 1e4 - 1e-6) / 1e4;
    expect(needInfo).toBeGreaterThan(0);
    const g = cresc(computeLayout(m, { canhoto: true, medir }));
    expect(g.info).toBe(needInfo);
    expect(g.serv).toBe(r(freedSemPessoas - needInfo));
  });

  it("as necessidades excedem a altura liberada: divide na proporção, soma exata", () => {
    const m = semPessoas();
    m.descCodTrib = "c";
    m.xDescServ = "d".repeat(203 * 30);
    m.infoCompl = "i".repeat(203 * 40);
    const needDesc = 2 * 0.05 + lc + lineCm(6) + 30 * lc - (14.42 - 13.39);
    const needInfo = 0.05 + 41 * lc - 5.42;
    const g = cresc(computeLayout(m, { canhoto: true, medir }));
    expect(r(g.serv + g.info)).toBe(freedSemPessoas);
    expect(g.serv / freedSemPessoas).toBeCloseTo(needDesc / (needDesc + needInfo), 3);
  });

  it("descCodTrib de várias linhas entra na necessidade (até 3 linhas)", () => {
    const m = semPessoas();
    m.xDescServ = "curta";
    m.infoCompl = "i".repeat(203 * 40); // pede mais do que a altura liberada
    m.descCodTrib = "c";
    const g1 = cresc(computeLayout(m, { canhoto: true, medir }));
    m.descCodTrib = "c".repeat(203 * 3);
    const g3 = cresc(computeLayout(m, { canhoto: true, medir }));
    m.descCodTrib = "c".repeat(203 * 8); // limitado a 3 linhas
    const g8 = cresc(computeLayout(m, { canhoto: true, medir }));
    expect(g3.serv).toBeGreaterThan(g1.serv);
    expect(g8.serv).toBe(g3.serv);
  });

  it("sem altura liberada o medidor não muda nada", () => {
    const m = full();
    m.xDescServ = "d".repeat(5000);
    expect(computeLayout(m, { canhoto: true, medir })).toEqual(computeLayout(m, { canhoto: true }));
  });
});
