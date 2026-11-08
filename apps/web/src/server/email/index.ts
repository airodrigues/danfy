import { log } from "../log";

export interface MensagemEmail {
  para: string;
  assunto: string;
  texto: string;
}

export interface EnviadorEmail {
  enviar(m: MensagemEmail): Promise<void>;
}

/** Resend via fetch. Erros não carregam o corpo da resposta nem o conteúdo da mensagem. */
export function criarEnviadorResend(o: {
  apiKey: string;
  from: string;
  fetch: typeof fetch;
  /** Tempo máximo da chamada (padrão 5000 ms); injetável para teste. */
  timeoutMs?: number;
}): EnviadorEmail {
  return {
    async enviar(m) {
      const r = await o.fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${o.apiKey}`, "Content-Type": "application/json" },
        // CR/LF no assunto permitiria injetar cabeçalhos de e-mail.
        body: JSON.stringify({ from: o.from, to: m.para, subject: m.assunto.replace(/[\r\n]+/g, " "), text: m.texto }),
        signal: AbortSignal.timeout(o.timeoutMs ?? 5000),
      });
      if (!r.ok) throw new Error(`Resend respondeu ${r.status}`);
    },
  };
}

/** Teste: guarda as mensagens enviadas. */
export function criarEnviadorMemoria(): EnviadorEmail & { enviados: MensagemEmail[] } {
  const enviados: MensagemEmail[] = [];
  return {
    enviados,
    async enviar(m) {
      enviados.push({ ...m });
    },
  };
}

/** Desenvolvimento sem Resend: registra só o fato, sem destinatário nem conteúdo. */
export function criarEnviadorSemEnvio(): EnviadorEmail {
  return {
    async enviar() {
      log.info("email_nao_enviado");
    },
  };
}
