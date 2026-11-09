"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { TextArea } from "@ui5/webcomponents-react/TextArea";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "../../../../../i18n/navigation";
import type { PedidoAdmin, StatusPedidoFiltro } from "../../../../../server/admin/organizacoes";
import { Card } from "../../../../../ui/public/Card";
import s from "../admin.module.css";
import type { ResultadoAdmin } from "../organizacoes/acoes";

const valorDe = (e: unknown) => (e as { target: { value: string } }).target.value;
const STATUS: StatusPedidoFiltro[] = ["aberto", "atendido", "recusado", "todos"];

export type PedidoLinha = Omit<PedidoAdmin, "criadoEm"> & { criadoEm: string };

/** Sugestão de limite: volume estimado arredondado para cima até a próxima centena. */
export const sugerirLimite = (volume: number) => Math.max(100, Math.ceil(volume / 100) * 100);

type Alvo = { pedido: PedidoLinha; modo: "atender" | "recusar" };

export interface PedidosProps {
  locale: string;
  status: StatusPedidoFiltro;
  pedidos: PedidoLinha[];
  atender: (id: string, limite: number) => Promise<ResultadoAdmin>;
  recusar: (id: string, motivo?: string) => Promise<ResultadoAdmin>;
}

export function Pedidos({ locale, status, pedidos, atender, recusar }: PedidosProps) {
  const t = useTranslations("Admin.pedidos");
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [limite, setLimite] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<"faixa" | "falha" | "proibido" | null>(null);
  const [msg, setMsg] = useState<"atendido" | "recusado" | null>(null);
  const [salvando, setSalvando] = useState(false);
  const quando = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-GB", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });

  function abrir(pedido: PedidoLinha, modo: Alvo["modo"]) {
    setAlvo({ pedido, modo });
    setLimite(String(sugerirLimite(pedido.volumeMensalEstimado)));
    setMotivo("");
    setErro(null);
    setMsg(null);
  }

  async function confirmar() {
    if (!alvo) return;
    let n = 0;
    if (alvo.modo === "atender") {
      n = Number(limite.trim());
      if (limite.trim() === "" || !Number.isInteger(n) || n < 0 || n > 1_000_000) return setErro("faixa");
    }
    setSalvando(true);
    try {
      const r =
        alvo.modo === "atender"
          ? await atender(alvo.pedido.id, n)
          : await recusar(alvo.pedido.id, motivo.trim() || undefined);
      if (r.ok) {
        setMsg(alvo.modo === "atender" ? "atendido" : "recusado");
        setAlvo(null);
      } else setErro(r.codigo === "PROIBIDO" ? "proibido" : "falha");
    } catch {
      setErro("falha");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <h1 className={s.titulo}>{t("titulo")}</h1>
      <nav className={s.linhaBotoes} aria-label={t("filtro")}>
        {STATUS.map((x) => (
          <Link
            key={x}
            href={{ pathname: "/admin/pedidos", query: { status: x } }}
            className={s.navItem}
            aria-current={x === status ? "page" : undefined}
          >
            {t(`status.${x}`)}
          </Link>
        ))}
      </nav>
      {msg ? (
        <p role="status" className={s.ok}>
          {t(msg === "atendido" ? "atendidoOk" : "recusadoOk")}
        </p>
      ) : null}
      <Card>
        {pedidos.length === 0 ? (
          <p className={s.mudo}>{t("vazio")}</p>
        ) : (
          <div className={s.tabelaRolavel}>
            <table className={s.tabela}>
              <thead>
                <tr>
                  <th>{t("org")}</th>
                  <th className={s.num}>{t("volume")}</th>
                  <th>{t("uso")}</th>
                  <th className={s.num}>{t("usoMes")}</th>
                  <th>{t("contato")}</th>
                  <th>{t("data")}</th>
                  <th>{t("situacao")}</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id}>
                    <td>{p.orgNome}</td>
                    <td className={s.num}>{p.volumeMensalEstimado}</td>
                    <td>{t(`usos.${p.uso}`)}</td>
                    <td className={s.num}>
                      {p.usado} / {p.limiteEfetivo}
                    </td>
                    <td>
                      {p.email ?? "—"}
                      {p.telefone ? <div className={s.mudo}>{p.telefone}</div> : null}
                      {p.mensagem ? <div className={s.mudo}>{p.mensagem}</div> : null}
                    </td>
                    <td>{quando.format(new Date(p.criadoEm))}</td>
                    <td>
                      {p.status === "aberto" ? (
                        <div className={s.linhaBotoes}>
                          <Button design="Emphasized" onClick={() => abrir(p, "atender")}>
                            {t("atender")}
                          </Button>
                          <Button design="Transparent" onClick={() => abrir(p, "recusar")}>
                            {t("recusar")}
                          </Button>
                        </div>
                      ) : (
                        <>
                          {t(`status.${p.status}`)}
                          {p.limiteAplicado !== null ? ` (${p.limiteAplicado})` : ""}
                          {p.motivoRecusa ? <div className={s.mudo}>{t("motivoRecusa", { motivo: p.motivoRecusa })}</div> : null}
                        </>
                      )}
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
        headerText={alvo ? t(alvo.modo === "atender" ? "tituloAtender" : "tituloRecusar", { org: alvo.pedido.orgNome }) : ""}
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
        {alvo?.modo === "atender" ? (
          <label className={s.campo}>
            <span>{t("novoLimite", { volume: alvo.pedido.volumeMensalEstimado })}</span>
            <Input
              type="Number"
              accessibleName={t("novoLimite", { volume: alvo.pedido.volumeMensalEstimado })}
              value={limite}
              valueState={erro === "faixa" ? "Negative" : "None"}
              onInput={(e) => setLimite(valorDe(e))}
            />
          </label>
        ) : (
          <label className={s.campo}>
            <span>{t("motivo")}</span>
            <TextArea accessibleName={t("motivo")} rows={3} maxlength={500} value={motivo} onInput={(e) => setMotivo(valorDe(e))} />
          </label>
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
