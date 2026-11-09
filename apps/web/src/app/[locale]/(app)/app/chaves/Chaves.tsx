"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rastrear } from "../../../../../ui/analytics";
import { Card } from "../../../../../ui/public/Card";
import s from "../_conta/conta.module.css";
import { formatarDataHora } from "../_historico/formatar";
import type { ResultadoCriarChave, ResultadoRevogar } from "./acoes";

export interface ItemChave {
  id: string;
  nome: string;
  prefixo: string;
  criadoEm: string;
  ultimoUsoEm: string | null;
  revogadaEm: string | null;
}

const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

export function Chaves({
  itens,
  locale,
  criar,
  revogar,
}: {
  itens: ItemChave[];
  locale: string;
  criar: (nome: string) => Promise<ResultadoCriarChave>;
  revogar: (id: string) => Promise<ResultadoRevogar>;
}) {
  const t = useTranslations("Chaves");
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<"nome" | "falha" | null>(null);
  const [criando, setCriando] = useState(false);
  // A chave em claro vive só neste estado e some ao fechar o diálogo.
  const [chaveNova, setChaveNova] = useState<string | null>(null);
  const [copiada, setCopiada] = useState(false);
  const [alvo, setAlvo] = useState<ItemChave | null>(null);
  const [revogando, setRevogando] = useState(false);

  async function submeter() {
    const limpo = nome.trim();
    if (limpo.length < 1 || limpo.length > 60) return setErro("nome");
    setErro(null);
    setCriando(true);
    try {
      const r = await criar(limpo);
      if (r.ok) {
        rastrear("chave_criada");
        setChaveNova(r.chave);
        setNome("");
        router.refresh();
      } else setErro(r.codigo === "VALIDACAO" ? "nome" : "falha");
    } catch {
      setErro("falha");
    } finally {
      setCriando(false);
    }
  }

  function fecharChave() {
    setChaveNova(null);
    setCopiada(false);
  }

  async function copiar() {
    if (chaveNova === null) return;
    try {
      await navigator.clipboard.writeText(chaveNova);
      setCopiada(true);
    } catch {
      // Sem permissão de área de transferência: a chave segue selecionável na tela.
    }
  }

  async function confirmarRevogar() {
    if (!alvo) return;
    setRevogando(true);
    try {
      const r = await revogar(alvo.id);
      if (r.ok) router.refresh();
      else setErro("falha");
    } catch {
      setErro("falha");
    } finally {
      setRevogando(false);
      setAlvo(null);
    }
  }

  const data = (v: string) => formatarDataHora(new Date(v), locale);
  return (
    <div className={s.pagina}>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <p className={s.intro}>{t("intro")}</p>

      <Card>
        <form
          className={s.linhaCriar}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submeter();
          }}
        >
          <label className={s.campo}>
            <span>{t("nome")}</span>
            <Input
              accessibleName={t("nome")}
              placeholder={t("nomeDica")}
              value={nome}
              maxlength={60}
              valueState={erro === "nome" ? "Negative" : "None"}
              onInput={(e) => setNome(valorDe(e))}
            />
          </label>
          <Button design="Emphasized" disabled={criando} onClick={() => void submeter()}>
            {t("criar")}
          </Button>
        </form>
        {erro === "nome" ? (
          <p role="alert" className={s.erro}>
            {t("erroNome")}
          </p>
        ) : null}
        {erro === "falha" ? (
          <p role="alert" className={s.erro}>
            {t("falha")}
          </p>
        ) : null}
      </Card>

      <Card titulo={t("lista.titulo")}>
        {itens.length === 0 ? (
          <p className={s.mudo}>{t("lista.vazio")}</p>
        ) : (
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th scope="col">{t("lista.nome")}</th>
                  <th scope="col">{t("lista.prefixo")}</th>
                  <th scope="col">{t("lista.criada")}</th>
                  <th scope="col">{t("lista.ultimoUso")}</th>
                  <th scope="col">{t("lista.estado")}</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {itens.map((k) => (
                  <tr key={k.id}>
                    <td>{k.nome}</td>
                    <td className={s.codigo}>{k.prefixo}…</td>
                    <td>{data(k.criadoEm)}</td>
                    <td>{k.ultimoUsoEm ? data(k.ultimoUsoEm) : t("lista.nunca")}</td>
                    <td>{k.revogadaEm ? t("lista.revogada") : t("lista.ativa")}</td>
                    <td>
                      {k.revogadaEm ? null : (
                        <Button design="Transparent" onClick={() => setAlvo(k)}>
                          {t("lista.revogar")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {chaveNova !== null ? (
        <Dialog
          open
          headerText={t("dialogo.titulo")}
          onClose={fecharChave}
          footer={
            <>
              <Button design="Emphasized" onClick={() => void copiar()}>
                {t("dialogo.copiar")}
              </Button>
              <Button design="Transparent" onClick={fecharChave}>
                {t("dialogo.fechar")}
              </Button>
            </>
          }
        >
          <div className={s.dialogoCorpo}>
            <p>{t("dialogo.aviso")}</p>
            <code className={s.chaveClara} data-testid="chave-clara">
              {chaveNova}
            </code>
            {copiada ? (
              <p role="status" className={s.ok}>
                {t("dialogo.copiada")}
              </p>
            ) : null}
          </div>
        </Dialog>
      ) : null}

      {alvo ? (
        <Dialog
          open
          headerText={t("revogar.titulo")}
          onClose={() => setAlvo(null)}
          footer={
            <>
              <Button design="Negative" disabled={revogando} onClick={() => void confirmarRevogar()}>
                {t("revogar.confirmar")}
              </Button>
              <Button design="Transparent" onClick={() => setAlvo(null)}>
                {t("revogar.cancelar")}
              </Button>
            </>
          }
        >
          <p>{t("revogar.texto", { nome: alvo.nome })}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
