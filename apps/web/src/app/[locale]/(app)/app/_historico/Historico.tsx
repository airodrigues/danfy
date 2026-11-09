"use client";

import "../../../../../ui/app/ui5-init";
import { FlexibleColumnLayout } from "@ui5/webcomponents-react/FlexibleColumnLayout";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "../../../../../i18n/navigation";
import type { DetalheRender, LinhaHistorico } from "../../../../../server/renders/queries";
import type { ResultadoPedido } from "../acoes";
import { Card } from "../../../../../ui/public/Card";
import { AreaEnvio, type GeracaoConcluida } from "./AreaEnvio";
import { DialogoPedido } from "./DialogoPedido";
import { EstadoVazio } from "./EstadoVazio";
import { Filtros } from "./Filtros";
import { paraQuery, temFiltros, type FiltrosUrl } from "./filtros-url";
import s from "./historico.module.css";
import { PainelDetalhe } from "./PainelDetalhe";
import { Tabela } from "./Tabela";
import { UsoDoMes } from "./UsoDoMes";

export interface HistoricoProps {
  itens: LinhaHistorico[];
  proximoCursor: string | null;
  filtros: FiltrosUrl;
  canhotoPadrao: boolean;
  maxBytes: number;
  uso: { usado: number; limite: number };
  /** Server Action: detalhe como o usuário (RLS), escopado pela sessão. */
  carregarDetalhe: (id: string) => Promise<DetalheRender | null>;
  /** Gancho extra ao abrir o diálogo de pedido de mais cota. */
  onPrecisoDeMais?: () => void;
  /** Pedido aberto da organização (data de criação); troca o link pelo aviso "Pedido enviado em dd/mm". */
  pedidoAbertoEm?: Date | null;
  /** Server Action do pedido; sem ela o diálogo não existe. */
  enviarPedido?: (e: {
    volume: number;
    uso: "web" | "api" | "ambos";
    telefone?: string;
    mensagem?: string;
  }) => Promise<ResultadoPedido>;
}

export function Historico({
  itens,
  proximoCursor,
  filtros,
  canhotoPadrao,
  maxBytes,
  uso,
  carregarDetalhe,
  onPrecisoDeMais,
  pedidoAbertoEm = null,
  enviarPedido,
}: HistoricoProps) {
  const t = useTranslations("Historico");
  const format = useFormatter();
  const router = useRouter();
  const [novas, setNovas] = useState<LinhaHistorico[]>([]);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [usoAtual, setUsoAtual] = useState(uso);
  const [dialogo, setDialogo] = useState(false);
  const [pedidoEm, setPedidoEm] = useState<Date | null>(pedidoAbertoEm);
  useEffect(() => setPedidoEm(pedidoAbertoEm), [pedidoAbertoEm?.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  const pedidoRotulo = pedidoEm
    ? t("pedido.enviadoEm", {
        data: format.dateTime(pedidoEm, { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }),
      })
    : undefined;
  const abrirDialogo = () => {
    onPrecisoDeMais?.();
    if (enviarPedido) setDialogo(true);
  };

  // O servidor é a fonte da verdade: quando ele devolve dados novos, valem eles.
  useEffect(() => setUsoAtual(uso), [uso.usado, uso.limite]); // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = useMemo(() => {
    // Só a primeira página recebe a linha nova no topo; as já presentes na lista não se repetem.
    const jaNaLista = new Set(itens.map((i) => i.id));
    const topo = filtros.cursor ? [] : novas.filter((n) => !jaNaLista.has(n.id));
    return [...topo, ...itens];
  }, [itens, novas, filtros.cursor]);

  const selecionada = linhas.find((l) => l.id === selecionadoId) ?? null;

  function aoGerar({ meta, cota }: GeracaoConcluida) {
    if (meta.renderId) {
      const nova: LinhaHistorico = {
        id: meta.renderId,
        criadoEm: new Date(),
        numero: meta.numero || null,
        tomadorNome: null,
        valorLiquidoCentavos: meta.valorCentavos ?? null,
        canal: "web",
        status: "sucesso",
        codigoErro: null,
        situacao: meta.situacao === "cancelada" || meta.situacao === "substituida" ? meta.situacao : "normal",
      };
      setNovas((atual) => [nova, ...atual.filter((n) => n.id !== nova.id)]);
      setSelecionadoId(nova.id);
    }
    if (cota) setUsoAtual({ usado: Math.max(0, cota.limite - cota.restante), limite: cota.limite });
    router.refresh(); // reconcilia a lista e o uso com o servidor (tomador, ordem, contagem)
  }

  const vazioDeVerdade = linhas.length === 0 && !temFiltros(filtros) && !filtros.cursor;
  const lista = (
    <div className={s.listaColuna}>
      <Filtros filtros={filtros} />
      {linhas.length === 0 ? (
        <p className={s.mudo}>{t("tabela.semResultado")}</p>
      ) : (
        <Tabela linhas={linhas} selecionadoId={selecionadoId} onAbrir={setSelecionadoId} />
      )}
      {filtros.cursor ? (
        <Link href={{ pathname: "/app", query: paraQuery(filtros) }} className={s.linkPaginacao}>
          {t("tabela.primeiraPagina")}
        </Link>
      ) : null}
      {proximoCursor ? (
        <Link
          href={{ pathname: "/app", query: { ...paraQuery(filtros), cursor: proximoCursor } }}
          className={s.linkPaginacao}
        >
          {t("tabela.carregarMais")}
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className={s.pagina}>
      <div className={s.topo}>
        <AreaEnvio
          maxBytes={maxBytes}
          canhotoPadrao={canhotoPadrao}
          onGerado={aoGerar}
          onFalha={() => router.refresh()}
          onPrecisoDeMais={abrirDialogo}
          pedidoRotulo={pedidoRotulo}
        />
        <UsoDoMes
          usado={usoAtual.usado}
          limite={usoAtual.limite}
          onPrecisoDeMais={abrirDialogo}
          pedidoRotulo={pedidoRotulo}
        />
      </div>
      {enviarPedido ? (
        <DialogoPedido
          aberto={dialogo}
          onFechar={() => setDialogo(false)}
          onEnviado={() => {
            setPedidoEm(new Date());
            router.refresh();
          }}
          enviar={enviarPedido}
        />
      ) : null}
      {vazioDeVerdade ? (
        <EstadoVazio />
      ) : (
      <Card>
        <FlexibleColumnLayout
          className={s.fcl}
          layout={selecionada ? "TwoColumnsStartExpanded" : "OneColumn"}
          startColumn={lista}
          midColumn={
            selecionada ? (
              // O FlexibleColumnLayout repassa `slot="midColumn"` ao elemento raiz recebido; um componente
              // React não o encaminha ao DOM, e a coluna ficaria vazia. O <div> recebe o slot.
              <div className={s.detalheColuna}>
                <PainelDetalhe
                  key={selecionada.id}
                  linha={selecionada}
                  carregar={carregarDetalhe}
                  onFechar={() => setSelecionadoId(null)}
                />
              </div>
            ) : undefined
          }
        />
      </Card>
      )}
    </div>
  );
}
