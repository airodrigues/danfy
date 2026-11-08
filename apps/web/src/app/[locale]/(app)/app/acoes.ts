"use server";

import { lerEmailAviso } from "../../../../server/settings";
import { obterAdminNotifyEmail, obterDb, obterEnviadorEmail, obterResolverSessao, obterSiteUrl } from "../../../../server/deps";
import { ErroApp } from "../../../../server/erros-app";
import { criarPedido, type UsoPedido } from "../../../../server/quota-requests";

export type ResultadoPedido = { ok: true } | { ok: false; codigo: "VALIDACAO" | "PEDIDO_JA_ABERTO" | "PROIBIDO" | "ERRO"; campo?: string };

/**
 * "Preciso de mais": a organização e o usuário vêm sempre da sessão (Server Actions são endpoints
 * públicos); nada de identificadores vindos do cliente.
 */
export async function enviarPedidoLimite(entrada: {
  volume: number;
  uso: UsoPedido;
  telefone?: string;
  mensagem?: string;
}): Promise<ResultadoPedido> {
  const sessao = await obterResolverSessao()();
  if (!sessao) return { ok: false, codigo: "PROIBIDO" };
  try {
    await criarPedido(
      obterDb(),
      obterEnviadorEmail(),
      {
        orgId: sessao.orgId,
        userId: sessao.userId,
        volumeMensalEstimado: Number(entrada.volume),
        uso: entrada.uso,
        telefone: typeof entrada.telefone === "string" ? entrada.telefone : undefined,
        mensagem: typeof entrada.mensagem === "string" ? entrada.mensagem : undefined,
      },
      await lerEmailAviso(obterDb(), obterAdminNotifyEmail()),
      obterSiteUrl(),
    );
    return { ok: true };
  } catch (e) {
    if (e instanceof ErroApp && (e.codigo === "VALIDACAO" || e.codigo === "PEDIDO_JA_ABERTO")) {
      return { ok: false, codigo: e.codigo, ...(e.campo ? { campo: e.campo } : {}) };
    }
    return { ok: false, codigo: "ERRO" };
  }
}
