export type CodigoErroApp = "VALIDACAO" | "PEDIDO_JA_ABERTO" | "CONFIRMACAO_INVALIDA" | "PROIBIDO";

/**
 * Erro de regra do app (telas e Server Actions), distinto do `DanfyError` da geração.
 * A mensagem exibida vem de `messages/*` em `errosApp.<codigo>`; `message` é só técnica.
 */
export class ErroApp extends Error {
  readonly codigo: CodigoErroApp;
  readonly campo?: string;

  constructor(codigo: CodigoErroApp, campo?: string) {
    super(campo === undefined ? codigo : `${codigo}: ${campo}`);
    this.name = "ErroApp";
    this.codigo = codigo;
    if (campo !== undefined) this.campo = campo;
  }
}
