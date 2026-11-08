import type { DanfseModel } from "../documents/danfse/model.js";

/** Identificadores dos blocos do DANFSe, na ordem vertical do layout. */
export type BlockId =
  | "cabecalho"
  | "identificacao"
  | "prestador"
  | "tomador"
  | "destinatario"
  | "intermediario"
  | "servico"
  | "issqn"
  | "federal"
  | "ibscbs"
  | "totais"
  | "infoCompl"
  | "canhoto";

/**
 * Campo posicionado (medidas em cm, a partir da borda do papel — item 2.4.5 da NT-008 v1.02).
 * Os campos de id 'logo' | 'titulo' | 'qr' | 'qrTexto' são caixas especiais: `value` devolve '' e o
 * desenhador (Tarefa 13) os trata pelo id.
 */
export interface FieldSpec {
  id: string;
  /** Acessor para o texto do campo dentro do modelo. */
  value: (m: DanfseModel) => string;
  /** Rótulo conforme o Anexo I; null para campos sem rótulo. */
  label: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Tamanho máximo de exibição (LIMITES ou coluna "Tam." da NT). */
  maxChars?: number;
  /** 'ident' = 7pt negrito CAIXA ALTA (bloco de identificação); 'campo' = demais. */
  labelStyle: "ident" | "campo";
  shaded?: boolean;
  /** Rótulo desenhado como no Anexo I (CAIXA ALTA) e valor em negrito. */
  emphasis?: boolean;
  wrap?: boolean;
  /** Cresce com o conteúdo (item 2.3): só xDescServ e infoCompl. */
  growable?: boolean;
}

export type BlockSuppression = "nota2" | "nota3" | "nota4" | "nota5-row" | "canhoto" | "nota6-row";
export type RowSuppression = "nota5-row" | "nota6-row" | "nota1-row";

export interface BlockSpec {
  id: BlockId;
  title: string | null;
  y: number;
  h: number;
  fields: FieldSpec[];
  /** Índices de `fields` agrupados por linha visual. */
  rows: number[][];
  /** Supressão do bloco inteiro. */
  suppressible?: BlockSuppression;
  /**
   * Supressão por linha: chave = índice em `rows`. 'nota1-row' (Endereço/E-mail) é opcional e não é
   * aplicada por padrão; 'nota5-row' vale quando todos os campos da linha estão vazios; 'nota6-row'
   * (PIS/COFINS) só para competência até 31/12/2026.
   */
  rowSuppressible?: Record<number, RowSuppression>;
  growable?: boolean;
}

export interface LayoutSpec {
  page: { w: 21.0; h: 29.7 };
  area: { x: 0.3; y: 0.3; w: 20.4 };
  blocks: BlockSpec[];
}
