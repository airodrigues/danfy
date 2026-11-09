"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "../../i18n/navigation";
import type { EntradaAuth, ErroAuth, ResultadoAuth } from "../../server/auth/fluxos";
import { SENHA_MIN } from "../../server/auth/fluxos";
import type { ConfigSupabasePublica } from "../../server/supabase/config";
import { criarSupabaseNavegador } from "../../server/supabase/browser";
import s from "./auth.module.css";
import { Button } from "./Button";
import { Card } from "./Card";
import { Turnstile, type TurnstileHandle } from "./Turnstile";

export type ModoAuth = "entrar" | "cadastro" | "recuperar" | "nova";

export interface AcoesAuth {
  cadastrar(entrada: EntradaAuth): Promise<ResultadoAuth>;
  recuperar(entrada: EntradaAuth): Promise<ResultadoAuth>;
  novaSenha(entrada: { senha: string }): Promise<ResultadoAuth>;
}

const CHAVE_ERRO: Record<ErroAuth, string> = {
  TURNSTILE: "turnstile",
  SENHA_CURTA: "senhaCurta",
  SENHA_FRACA: "senhaFraca",
  EMAIL_INVALIDO: "emailInvalido",
  SEM_SESSAO: "semSessao",
  GENERICO: "generico",
};

type Estado =
  | { tipo: "form" }
  | { tipo: "confira"; email: string }
  | { tipo: "recuperacaoEnviada" }
  | { tipo: "novaOk" };

function emailOk(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/**
 * Formulário de autenticação. Entrar e Google/Microsoft usam o cliente do navegador; cadastro,
 * recuperação e nova senha passam por Server Actions. O token do Turnstile segue como `captchaToken`
 * e é validado pelo próprio Supabase Auth (CAPTCHA nativo); OAuth não precisa dele.
 */
export function AuthForm({
  modo,
  locale,
  siteKey,
  supabase,
  acoes,
  senhaMin = SENHA_MIN,
}: {
  modo: ModoAuth;
  locale: "pt" | "en";
  siteKey: string;
  supabase: ConfigSupabasePublica | null;
  acoes?: AcoesAuth;
  /** Mínimo de caracteres da senha (o servidor também impõe). */
  senhaMin?: number;
}) {
  const t = useTranslations("Auth");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [naoConfirmado, setNaoConfirmado] = useState(false);
  const [pendente, setPendente] = useState(false);
  const [estado, setEstado] = useState<Estado>({ tipo: "form" });
  const turnstile = useRef<TurnstileHandle>(null);

  useEffect(() => {
    // O callback devolve ?erro=callback quando a troca do código falha.
    if (new URLSearchParams(window.location.search).get("erro") === "callback") setErro("callback");
  }, []);

  const cliente = () => (supabase ? criarSupabaseNavegador(supabase) : null);
  const mostrarErro = (chave: string) => {
    setAviso(null);
    setErro(chave);
  };

  async function token(): Promise<string | null> {
    if (!siteKey) return ""; // sem widget: cadastro/recuperação respondem TURNSTILE (mensagem localizada)
    try {
      return (await turnstile.current?.obterToken()) ?? "";
    } catch {
      return null;
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (pendente) return;
    setErro(null);
    setAviso(null);
    setNaoConfirmado(false);

    if (modo !== "nova" && !emailOk(email.trim())) return mostrarErro("emailInvalido");
    if ((modo === "cadastro" || modo === "nova") && senha.length < senhaMin) return mostrarErro("senhaCurta");
    if (modo === "entrar" && !senha) return mostrarErro("credenciais");

    setPendente(true);
    try {
      if (modo === "nova") {
        if (!acoes) return mostrarErro("indisponivel");
        const r = await acoes.novaSenha({ senha });
        if (!r.ok) return mostrarErro(CHAVE_ERRO[r.erro]);
        setEstado({ tipo: "novaOk" });
        window.location.assign(`/${locale}/app`);
        return;
      }

      if (modo === "cadastro" || modo === "recuperar") {
        const tk = await token();
        if (tk === null) return mostrarErro("turnstile");
        if (!acoes) return mostrarErro("indisponivel");
        const entrada = { email: email.trim(), senha, token: tk, locale };
        const r = modo === "cadastro" ? await acoes.cadastrar(entrada) : await acoes.recuperar(entrada);
        if (!r.ok) return mostrarErro(CHAVE_ERRO[r.erro]);
        if (modo === "cadastro" && r.logado) {
          // Projeto sem confirmação de e-mail: a sessão já existe (cookies gravados pela ação).
          window.location.assign(`/${locale}/app?conta=nova`);
          return;
        }
        setEstado(modo === "cadastro" ? { tipo: "confira", email: email.trim() } : { tipo: "recuperacaoEnviada" });
        return;
      }

      const sb = cliente();
      if (!sb) return mostrarErro("indisponivel");

      if (modo === "entrar") {
        const tk = await token();
        if (tk === null) return mostrarErro("turnstile");
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password: senha,
          ...(tk ? { options: { captchaToken: tk } } : {}),
        });
        if (!error) {
          window.location.assign(`/${locale}/app`);
          return;
        }
        if (error.code === "captcha_failed") return mostrarErro("turnstile");
        // Só "não confirmado" é distinto, e o Auth só o devolve depois de a senha conferir.
        if (error.code === "email_not_confirmed") {
          setNaoConfirmado(true);
          return;
        }
        return mostrarErro("credenciais");
      }
    } catch {
      mostrarErro("generico");
    } finally {
      setPendente(false);
    }
  }

  async function reenviar() {
    try {
      const sb = cliente();
      if (!sb) return mostrarErro("indisponivel");
      const tk = await token();
      if (tk === null) return mostrarErro("turnstile");
      const { error } = await sb.auth.resend({
        type: "signup",
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/${locale}/app`)}`,
          ...(tk ? { captchaToken: tk } : {}),
        },
      });
      if (error) return mostrarErro(error.code === "captcha_failed" ? "turnstile" : "generico");
      setErro(null);
      setAviso("reenviado");
    } catch {
      mostrarErro("generico");
    }
  }

  async function social(provider: "google" | "azure") {
    setErro(null);
    const sb = cliente();
    if (!sb) return mostrarErro("indisponivel");
    const next = `/${locale}/app${modo === "cadastro" ? "?conta=nova" : ""}`;
    const { error } = await sb.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // A Microsoft só devolve o e-mail se o escopo for pedido; o Danfy associa a conta ao e-mail.
        ...(provider === "azure" ? { scopes: "email" } : {}),
      },
    });
    if (error) mostrarErro("generico");
  }

  if (estado.tipo === "confira") {
    return (
      <Card titulo={t("confira.titulo")}>
        <p role="status">{t("confira.texto", { email: estado.email })}</p>
      </Card>
    );
  }
  if (estado.tipo === "recuperacaoEnviada") {
    return (
      <Card titulo={t("recuperacaoEnviada.titulo")}>
        <p role="status">{t("recuperacaoEnviada.texto")}</p>
      </Card>
    );
  }
  if (estado.tipo === "novaOk") {
    return (
      <Card>
        <p role="status">{t("novaOk")}</p>
      </Card>
    );
  }

  const mostrarSocial = modo === "entrar" || modo === "cadastro";
  const exigeSenha = modo !== "recuperar";
  const usaTurnstile = modo !== "nova";

  return (
    <Card>
      <h1 className={s.h1}>{t(`titulo.${modo}`)}</h1>
      <p className={s.sub}>{t(`subtitulo.${modo}`, { min: senhaMin })}</p>

      {mostrarSocial ? (
        <>
          <div className={s.social}>
            <Button variante="secundario" onClick={() => void social("google")}>
              {t("google")}
            </Button>
            <Button variante="secundario" onClick={() => void social("azure")}>
              {t("microsoft")}
            </Button>
          </div>
          <div className={s.separador}>{t("ou")}</div>
        </>
      ) : null}

      <form className={s.form} onSubmit={(e) => void enviar(e)} noValidate>
        {modo !== "nova" ? (
          <div className={s.campo}>
            <label className={s.rotulo} htmlFor="auth-email">
              {t("email")}
            </label>
            <input
              id="auth-email"
              className={s.entrada}
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        ) : null}

        {exigeSenha ? (
          <div className={s.campo}>
            <label className={s.rotulo} htmlFor="auth-senha">
              {modo === "nova" ? t("novaSenha") : t("senha")}
            </label>
            <input
              id="auth-senha"
              className={s.entrada}
              type="password"
              name="password"
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              aria-describedby={modo === "entrar" ? undefined : "auth-senha-dica"}
              required
            />
            {modo === "entrar" ? null : (
              <span id="auth-senha-dica" className={s.dica}>
                {t("senhaDica", { min: senhaMin })}
              </span>
            )}
          </div>
        ) : null}

        {usaTurnstile && siteKey ? <Turnstile siteKey={siteKey} ref={turnstile} /> : null}

        {erro ? (
          <p role="alert" className={s.erro}>
            {t(`erros.${erro}`, { min: senhaMin })}
          </p>
        ) : null}
        {naoConfirmado ? (
          <div role="alert" className={s.erro}>
            <p style={{ margin: 0 }}>{t("naoConfirmado")}</p>
            <Button variante="fantasma" onClick={() => void reenviar()}>
              {t("reenviar")}
            </Button>
          </div>
        ) : null}
        {aviso ? (
          <p role="status" className={s.ok}>
            {t(aviso)}
          </p>
        ) : null}

        <Button type="submit" disabled={pendente}>
          {pendente ? t("aguarde") : t(`acao.${modo}`)}
        </Button>
      </form>

      <nav className={s.links}>
        {modo === "entrar" ? (
          <>
            <Link href="/recuperar-senha">{t("esqueci")}</Link>
            <span>
              {t("semConta")} <Link href="/cadastro">{t("criarConta")}</Link>
            </span>
          </>
        ) : null}
        {modo === "cadastro" ? (
          <span>
            {t("jaTem")} <Link href="/entrar">{t("entrarLink")}</Link>
          </span>
        ) : null}
        {modo === "recuperar" || modo === "nova" ? <Link href="/entrar">{t("voltarEntrar")}</Link> : null}
      </nav>
    </Card>
  );
}
