import { FONT_MIN, lineCm, PAD } from "./fit.js";

/**
 * Geometria interna da área de descrição do bloco SERVIÇO PRESTADO, compartilhada pelo motor de fluxo (que mede a
 * altura de que a área precisa) e pelo desenhador (que a ocupa), para que medição e desenho concordem.
 *
 * A área vai do topo do campo descCodTrib até a base do campo xDescServ:
 *   PAD
 *   descCodTrib — sem rótulo, 7pt, quantas linhas precisar, no máximo DESC_COD_TRIB_MAX_LINHAS
 *   PAD
 *   rótulo "Descrição do Serviço" (6pt)
 *   xDescServ — 7pt, toda a altura restante ("..." só se ainda assim não couber)
 */

/** Mede a altura (cm) de `texto` quebrado em linhas na largura `larguraCm`, em `sizePt` pontos. Função pura. */
export type Medidor = (texto: string, larguraCm: number, sizePt: number) => number;

export const DESC_COD_TRIB_MAX_LINHAS = 3;
export const SERVICO_VALOR_PT = FONT_MIN.conteudo;
export const SERVICO_ROTULO_PT = FONT_MIN.rotulo;

/**
 * Linhas do descCodTrib: as de que ele `precisa`, até 3, sem tirar da descrição o rótulo e ao menos uma linha
 * (área sem altura liberada → 1 linha, com "..." se não couber). `alturaArea` em cm.
 */
export function linhasDescCodTrib(precisa: number, alturaArea: number): number {
  const lc = lineCm(SERVICO_VALOR_PT);
  const cabe = Math.floor((alturaArea - 2 * PAD - lineCm(SERVICO_ROTULO_PT) - lc) / lc + 1e-6);
  return Math.max(1, Math.min(DESC_COD_TRIB_MAX_LINHAS, precisa, cabe));
}

/** Altura (cm) da área para exibir `linhasDesc` linhas do descCodTrib, o rótulo e `alturaDescricao` cm de xDescServ. */
export function alturaAreaServico(linhasDesc: number, alturaDescricao: number): number {
  return 2 * PAD + linhasDesc * lineCm(SERVICO_VALOR_PT) + lineCm(SERVICO_ROTULO_PT) + alturaDescricao;
}
