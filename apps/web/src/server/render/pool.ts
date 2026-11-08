import { Worker } from "node:worker_threads";
import { DanfyError, loadIcpBrasilTrustStore, render, type ErrorCode, type RenderInput, type RenderResult } from "@danfy/core";
import type { PedidoWorker, RespostaWorker } from "./protocolo";

export type RenderFn = (input: RenderInput) => Promise<RenderResult>;

export interface RenderPool {
  executar: RenderFn;
  encerrar(): Promise<void>;
}

export interface RenderPoolOpts {
  /** Corte por geração, em ms (padrão 10 000). */
  timeoutMs?: number;
  /** Arquivo de um worker já executável pelo Node. Sem ele, usa o caminho no mesmo thread. */
  workerUrl?: URL;
}

interface Pendente {
  input: RenderInput;
  resolve: (r: RenderResult) => void;
  reject: (e: unknown) => void;
}

interface Ativo {
  pendente: Pendente;
  id: number;
  timer: NodeJS.Timeout;
}

function criarWorker(url: URL): Worker {
  // Fora do bundle (testes), o worker é .ts e precisa do loader tsx.
  return new Worker(url, url.pathname.endsWith(".ts") ? { execArgv: ["--import", "tsx"] } : {});
}

/**
 * Caminho adotado em produção (ver README, "Geração e corte de tempo"): o Next não empacota worker_threads
 * no servidor, então `render` roda no mesmo thread e perde a corrida contra o relógio. O trabalho não é
 * interrompido (risco aceito); a resposta ao cliente sai no prazo com TEMPO_ESGOTADO.
 */
function criarPoolNoMesmoThread(timeoutMs: number): RenderPool {
  let trustStore: ReturnType<typeof loadIcpBrasilTrustStore> | undefined;
  return {
    executar(input) {
      try {
        trustStore ??= loadIcpBrasilTrustStore();
      } catch {
        return Promise.reject(new DanfyError("ERRO_INTERNO", { motivo: "TRUST_STORE" }));
      }
      let timer: NodeJS.Timeout | undefined;
      const prazo = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new DanfyError("ERRO_INTERNO", { motivo: "TEMPO_ESGOTADO" })),
          timeoutMs,
        );
      });
      const trabalho = Promise.resolve().then(() => render(input, { trustStore }));
      trabalho.catch(() => {}); // evita rejeição não tratada se perder a corrida
      return Promise.race([trabalho, prazo]).finally(() => clearTimeout(timer));
    },
    encerrar: () => Promise.resolve(),
  };
}

/**
 * Com `workerUrl`: um worker por instância, reaproveitado; as gerações entram em fila (uma por vez).
 * Estourou o tempo: o worker é terminado e um novo é criado na próxima chamada.
 */
export function createRenderPool(opts: RenderPoolOpts = {}): RenderPool {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const urlOpcional = opts.workerUrl;
  if (!urlOpcional) return criarPoolNoMesmoThread(timeoutMs);
  const workerUrl: URL = urlOpcional;

  let worker: Worker | null = null;
  const fila: Pendente[] = [];
  let ativo: Ativo | null = null;
  let proximoId = 0;
  let encerrado = false;

  function descartarWorker(): void {
    const w = worker;
    worker = null;
    if (w) {
      w.removeAllListeners();
      w.on("error", () => {});
      void w.terminate();
    }
  }

  function tirarAtivo(): Pendente | null {
    if (!ativo) return null;
    clearTimeout(ativo.timer);
    const { pendente } = ativo;
    ativo = null;
    return pendente;
  }

  function falhar(e: unknown, matarWorker: boolean): void {
    const pendente = tirarAtivo();
    if (matarWorker) descartarWorker();
    pendente?.reject(e);
    proximo();
  }

  function obterWorker(): Worker {
    if (worker) return worker;
    const w = criarWorker(workerUrl);
    w.on("message", (r: RespostaWorker) => {
      if (!ativo || ativo.id !== r.id) return;
      const pendente = tirarAtivo();
      if (!pendente) return;
      if (r.ok) pendente.resolve(r.resultado);
      else if (r.erro) pendente.reject(new DanfyError(r.erro.codigo as ErrorCode, r.erro.detalhes));
      else pendente.reject(new DanfyError("ERRO_INTERNO"));
      proximo();
    });
    // Falha do worker (queda, erro ao carregar): nunca repassa a mensagem original.
    w.on("error", () => falhar(new DanfyError("ERRO_INTERNO", { motivo: "WORKER" }), true));
    w.on("exit", () => {
      if (worker === w) {
        worker = null;
        if (ativo) falhar(new DanfyError("ERRO_INTERNO", { motivo: "WORKER" }), false);
      }
    });
    worker = w;
    return w;
  }

  function proximo(): void {
    if (ativo) return;
    const pendente = fila.shift();
    if (!pendente) return;
    const id = ++proximoId;
    const timer = setTimeout(() => {
      if (ativo?.id === id) falhar(new DanfyError("ERRO_INTERNO", { motivo: "TEMPO_ESGOTADO" }), true);
    }, timeoutMs);
    ativo = { pendente, id, timer };
    try {
      const pedido: PedidoWorker = { id, input: pendente.input };
      obterWorker().postMessage(pedido);
    } catch {
      falhar(new DanfyError("ERRO_INTERNO", { motivo: "WORKER" }), true);
    }
  }

  return {
    executar(input) {
      if (encerrado) return Promise.reject(new DanfyError("ERRO_INTERNO", { motivo: "POOL_ENCERRADO" }));
      return new Promise<RenderResult>((resolve, reject) => {
        fila.push({ input, resolve, reject });
        proximo();
      });
    },
    async encerrar() {
      encerrado = true;
      const erro = new DanfyError("ERRO_INTERNO", { motivo: "POOL_ENCERRADO" });
      for (const p of fila.splice(0)) p.reject(erro);
      tirarAtivo()?.reject(erro);
      const w = worker;
      worker = null;
      if (w) {
        w.removeAllListeners();
        w.on("error", () => {});
        await w.terminate();
      }
    },
  };
}
