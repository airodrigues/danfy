"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TEMPO_MAX_MS = 15_000;

interface TurnstileApi {
  render(
    el: HTMLElement,
    opts: {
      sitekey: string;
      execution: "execute";
      appearance: "interaction-only";
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
    },
  ): string;
  execute(id: string): void;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileHandle {
  /** Executa uma nova verificação e devolve o token (uso único); rejeita em erro ou tempo esgotado. */
  obterToken(): Promise<string>;
}

let carregando: Promise<TurnstileApi> | undefined;

function carregarScript(): Promise<TurnstileApi> {
  carregando ??= new Promise<TurnstileApi>((resolver, rejeitar) => {
    if (window.turnstile) return resolver(window.turnstile);
    const el = document.createElement("script");
    el.src = SCRIPT_URL;
    el.async = true;
    el.onload = () => (window.turnstile ? resolver(window.turnstile) : rejeitar(new Error("turnstile")));
    el.onerror = () => {
      carregando = undefined; // permite nova tentativa no próximo envio
      rejeitar(new Error("turnstile"));
    };
    document.head.appendChild(el);
  });
  return carregando;
}

/**
 * Widget Turnstile invisível (modo gerenciado, só aparece se o Cloudflare exigir interação).
 * O token é de uso único: o pai chama `obterToken()` a cada envio.
 */
export function Turnstile({ siteKey, ref }: { siteKey: string; ref?: Ref<TurnstileHandle> }) {
  const caixa = useRef<HTMLDivElement>(null);
  const id = useRef<string | undefined>(undefined);
  const pendente = useRef<{ ok: (t: string) => void; falha: (e: Error) => void } | undefined>(undefined);

  useEffect(() => {
    let vivo = true;
    carregarScript()
      .then((api) => {
        if (!vivo || !caixa.current) return;
        id.current = api.render(caixa.current, {
          sitekey: siteKey,
          execution: "execute",
          appearance: "interaction-only",
          callback: (token) => pendente.current?.ok(token),
          "error-callback": () => pendente.current?.falha(new Error("turnstile")),
          "expired-callback": () => {},
        });
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (id.current !== undefined) window.turnstile?.remove(id.current);
      id.current = undefined;
    };
  }, [siteKey]);

  useImperativeHandle(ref, () => ({
    async obterToken() {
      const api = await carregarScript();
      // O render pode ainda estar pendente logo após a montagem.
      const limite = Date.now() + TEMPO_MAX_MS;
      while (id.current === undefined) {
        if (Date.now() > limite) throw new Error("turnstile");
        await new Promise((r) => setTimeout(r, 50));
      }
      const widget = id.current;
      return new Promise<string>((ok, falha) => {
        const timer = setTimeout(() => {
          pendente.current = undefined;
          falha(new Error("turnstile"));
        }, TEMPO_MAX_MS);
        pendente.current = {
          ok: (t) => {
            clearTimeout(timer);
            pendente.current = undefined;
            ok(t);
          },
          falha: (e) => {
            clearTimeout(timer);
            pendente.current = undefined;
            falha(e);
          },
        };
        api.reset(widget);
        api.execute(widget);
      });
    },
  }));

  return <div ref={caixa} />;
}
