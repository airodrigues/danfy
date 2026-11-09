"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Card } from "../../../../../ui/public/Card";
import { rethrowRedirect } from "../../../../../ui/app/redirect";
import { ThemeToggle } from "../../../../../ui/public/ThemeToggle";
import type { Theme } from "../../../../../ui/tokens";
import s from "../_conta/conta.module.css";
import type { ResultadoExclusao, ResultadoPerfil, ResultadoSenha } from "./acoes";

type Idioma = "pt" | "en";
const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export interface PerfilProps {
  email: string;
  inicial: { nome: string; idioma: Idioma };
  temaInicial: Theme;
  podeAlterarSenha: boolean;
  /** Mínimo de caracteres da senha, exibido na mensagem de senha curta. */
  senhaMin?: number;
  salvar: (e: { nome: string; idioma: string }) => Promise<ResultadoPerfil>;
  alterarSenha: (e: { senha: string }) => Promise<ResultadoSenha>;
  excluir: (confirmacaoEmail: string) => Promise<ResultadoExclusao>;
}

export function Perfil({ email, inicial, temaInicial, podeAlterarSenha, senhaMin = 10, salvar, alterarSenha, excluir }: PerfilProps) {
  const t = useTranslations("Perfil");
  const tt = useTranslations("Theme");
  const tErro = useTranslations("errosApp");
  const [nome, setNome] = useState(inicial.nome);
  const [idioma, setIdioma] = useState<Idioma>(inicial.idioma);
  const [msg, setMsg] = useState<"ok" | "nome" | "falha" | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [senha, setSenha] = useState("");
  const [msgSenha, setMsgSenha] = useState<"ok" | "curta" | "fraca" | "falha" | null>(null);

  const [excluindo, setExcluindo] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [erroExcluir, setErroExcluir] = useState<"CONFIRMACAO_INVALIDA" | "PROIBIDO" | "ERRO" | null>(null);
  const [apagando, setApagando] = useState(false);

  async function salvarPerfil() {
    if (nome.trim().length > 80) return setMsg("nome");
    setSalvando(true);
    setMsg(null);
    try {
      // Mudar o idioma redireciona (a action não retorna) para a mesma página no novo locale.
      const r = await salvar({ nome: nome.trim(), idioma });
      setMsg(r.ok ? "ok" : r.codigo === "VALIDACAO" ? "nome" : "falha");
    } catch (e) {
      rethrowRedirect(e);
      setMsg("falha");
    } finally {
      setSalvando(false);
    }
  }

  async function trocarSenha() {
    setMsgSenha(null);
    try {
      const r = await alterarSenha({ senha });
      if (r.ok) {
        setSenha("");
        setMsgSenha("ok");
      } else setMsgSenha(r.erro === "SENHA_CURTA" ? "curta" : r.erro === "SENHA_FRACA" ? "fraca" : "falha");
    } catch {
      setMsgSenha("falha");
    }
  }

  function fecharExclusao() {
    setExcluindo(false);
    setConfirmacao("");
    setErroExcluir(null);
  }

  async function confirmarExclusao() {
    setApagando(true);
    setErroExcluir(null);
    try {
      // Em sucesso a action encerra a sessão e redireciona; só falhas voltam aqui.
      const r = await excluir(confirmacao);
      setErroExcluir(r.codigo);
    } catch (e) {
      rethrowRedirect(e);
      setErroExcluir("ERRO");
    } finally {
      setApagando(false);
    }
  }

  return (
    <div className={s.pagina}>
      <h1 className={s.titulo}>{t("titulo")}</h1>

      <Card>
        <form
          className={s.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void salvarPerfil();
          }}
        >
          <p className={s.mudo}>{email}</p>
          <label className={s.campo}>
            <span>{t("nome")}</span>
            <Input
              accessibleName={t("nome")}
              value={nome}
              maxlength={80}
              valueState={msg === "nome" ? "Negative" : "None"}
              onInput={(e) => setNome(valorDe(e))}
            />
          </label>
          <label className={s.campo}>
            <span>{t("idioma")}</span>
            <Select
              accessibleName={t("idioma")}
              onChange={(e) => setIdioma((e.detail as { selectedOption: { value: string } }).selectedOption.value as Idioma)}
            >
              <Option value="pt" selected={idioma === "pt"}>
                Português
              </Option>
              <Option value="en" selected={idioma === "en"}>
                English
              </Option>
            </Select>
          </label>
          <div className={s.campo}>
            <span>{t("tema")}</span>
            <span>
              <ThemeToggle
                initial={temaInicial}
                label={tt("label")}
                names={{ light: tt("light"), dark: tt("dark"), system: tt("system") }}
              />
            </span>
          </div>
          <Button design="Emphasized" disabled={salvando} onClick={() => void salvarPerfil()}>
            {t("salvar")}
          </Button>
          {msg === "ok" ? (
            <p role="status" className={s.ok}>
              {t("salvo")}
            </p>
          ) : null}
          {msg === "nome" ? (
            <p role="alert" className={s.erro}>
              {t("erroNome")}
            </p>
          ) : null}
          {msg === "falha" ? (
            <p role="alert" className={s.erro}>
              {t("falha")}
            </p>
          ) : null}
        </form>
      </Card>

      {podeAlterarSenha ? (
        <Card titulo={t("senha.titulo")}>
          <form
            className={s.form}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void trocarSenha();
            }}
          >
            <label className={s.campo}>
              <span>{t("senha.nova")}</span>
              <Input
                type="Password"
                accessibleName={t("senha.nova")}
                value={senha}
                onInput={(e) => setSenha(valorDe(e))}
              />
            </label>
            <Button design="Emphasized" onClick={() => void trocarSenha()}>
              {t("senha.alterar")}
            </Button>
            {msgSenha === "ok" ? (
              <p role="status" className={s.ok}>
                {t("senha.ok")}
              </p>
            ) : null}
            {msgSenha && msgSenha !== "ok" ? (
              <p role="alert" className={s.erro}>
                {t(`senha.${msgSenha}`, { min: senhaMin })}
              </p>
            ) : null}
          </form>
        </Card>
      ) : null}

      <section className={s.perigo} aria-labelledby="zona-perigo">
        <h2 id="zona-perigo" className={s.perigoTitulo}>
          {t("perigo.titulo")}
        </h2>
        <p className={s.mudo}>{t("perigo.texto")}</p>
        <Button design="Negative" onClick={() => setExcluindo(true)}>
          {t("perigo.excluir")}
        </Button>
      </section>

      {excluindo ? (
        <Dialog
          open
          headerText={t("perigo.dialogoTitulo")}
          onClose={fecharExclusao}
          footer={
            <>
              <Button design="Negative" disabled={apagando} onClick={() => void confirmarExclusao()}>
                {t("perigo.confirmar")}
              </Button>
              <Button design="Transparent" onClick={fecharExclusao}>
                {t("perigo.cancelar")}
              </Button>
            </>
          }
        >
          <div className={s.dialogoCorpo}>
            <p>{t("perigo.dialogoTexto", { email })}</p>
            <Input
              accessibleName={t("perigo.campo")}
              value={confirmacao}
              onInput={(e) => setConfirmacao(valorDe(e))}
            />
            {erroExcluir ? (
              <p role="alert" className={s.erro}>
                {erroExcluir === "ERRO" ? t("falha") : tErro(erroExcluir)}
              </p>
            ) : null}
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
