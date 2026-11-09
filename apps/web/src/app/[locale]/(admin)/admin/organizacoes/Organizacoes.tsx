"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { OrgAdmin } from "../../../../../server/admin/organizacoes";
import { Card } from "../../../../../ui/public/Card";
import s from "../admin.module.css";
import type { ResultadoAdmin } from "./acoes";

const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;

type Alvo = { org: OrgAdmin; modo: "definir" | "remover" };

export interface OrganizacoesProps {
  q: string;
  orgs: OrgAdmin[];
  salvar: (orgId: string, limite: number | null) => Promise<ResultadoAdmin>;
}

export function Organizacoes({ q, orgs, salvar }: OrganizacoesProps) {
  const t = useTranslations("Admin.organizacoes");
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<"faixa" | "falha" | "proibido" | null>(null);
  const [msg, setMsg] = useState<"definido" | "removido" | null>(null);
  const [salvando, setSalvando] = useState(false);

  function abrir(org: OrgAdmin, modo: Alvo["modo"]) {
    setAlvo({ org, modo });
    setValor(String(org.override ?? org.limiteEfetivo));
    setErro(null);
    setMsg(null);
  }

  async function confirmar() {
    if (!alvo) return;
    let limite: number | null = null;
    if (alvo.modo === "definir") {
      const n = Number(valor.trim());
      if (valor.trim() === "" || !Number.isInteger(n) || n < 0 || n > 1_000_000) return setErro("faixa");
      limite = n;
    }
    setSalvando(true);
    try {
      const r = await salvar(alvo.org.id, limite);
      if (r.ok) {
        setMsg(alvo.modo === "definir" ? "definido" : "removido");
        setAlvo(null);
      } else setErro(r.codigo === "VALIDACAO" ? "faixa" : r.codigo === "PROIBIDO" ? "proibido" : "falha");
    } catch {
      setErro("falha");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <p className={s.intro}>{t("intro")}</p>
      <form className={s.linhaBotoes} method="get" role="search">
        <input
          name="q"
          type="search"
          defaultValue={q}
          maxLength={100}
          aria-label={t("buscar")}
          placeholder={t("buscar")}
          className={s.busca}
        />
        <Button design="Emphasized" type="Submit">
          {t("buscarBotao")}
        </Button>
      </form>
      {msg ? (
        <p role="status" className={s.ok}>
          {t(msg === "definido" ? "limiteDefinido" : "limiteRemovido")}
        </p>
      ) : null}
      <Card>
        {orgs.length === 0 ? (
          <p className={s.mudo}>{t("vazio")}</p>
        ) : (
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th>{t("org")}</th>
                  <th>{t("dono")}</th>
                  <th className={s.num}>{t("usado")}</th>
                  <th className={s.num}>{t("limite")}</th>
                  <th>{t("acoes")}</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id}>
                    <td>
                      {o.nome} <span className={s.mono}>({o.slug})</span>
                    </td>
                    <td>{o.emailDono ?? "—"}</td>
                    <td className={s.num}>{o.usado}</td>
                    <td className={s.num}>
                      {o.limiteEfetivo}
                      {o.override !== null ? ` (${t("especial")})` : ""}
                    </td>
                    <td>
                      <div className={s.linhaBotoes}>
                        <Button design="Transparent" onClick={() => abrir(o, "definir")}>
                          {t("limiteEspecial")}
                        </Button>
                        {o.override !== null ? (
                          <Button design="Transparent" onClick={() => abrir(o, "remover")}>
                            {t("removerLimite")}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Dialog
        open={alvo !== null}
        headerText={alvo ? t(alvo.modo === "definir" ? "tituloDefinir" : "tituloRemover", { org: alvo.org.nome }) : ""}
        onClose={() => setAlvo(null)}
        footer={
          <>
            <Button design="Emphasized" disabled={salvando} onClick={() => void confirmar()}>
              {t("confirmar")}
            </Button>
            <Button design="Transparent" onClick={() => setAlvo(null)}>
              {t("cancelar")}
            </Button>
          </>
        }
      >
        {alvo?.modo === "definir" ? (
          <label className={s.campo}>
            <span>{t("novoLimite")}</span>
            <Input
              type="Number"
              accessibleName={t("novoLimite")}
              value={valor}
              valueState={erro === "faixa" ? "Negative" : "None"}
              onInput={(e) => setValor(valorDe(e))}
            />
          </label>
        ) : (
          <p>{t("textoRemover")}</p>
        )}
        {erro === "faixa" ? (
          <p role="alert" className={s.erro}>
            {t("erroFaixa")}
          </p>
        ) : null}
        {erro === "falha" || erro === "proibido" ? (
          <p role="alert" className={s.erro}>
            {t(erro === "proibido" ? "proibido" : "falha")}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}
