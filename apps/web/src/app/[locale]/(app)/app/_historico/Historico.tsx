"use client";

import { FlexibleColumnLayout } from "@ui5/webcomponents-react/FlexibleColumnLayout";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "../../../../../i18n/navigation";
import type { DetalheRender, LinhaHistorico } from "../../../../../server/renders/queries";
import { Card } from "../../../../../ui/public/Card";
import { AreaEnvio, type GeracaoConcluida } from "./AreaEnvio";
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
  /** Abre o diálogo de pedido de mais cota (Tarefa 17). */
  onPrecisoDeMais?: () => void;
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
}: HistoricoProps) {
  const t = useTranslations("Historico");
  const router = useRouter();
  const [novas, setNovas] = useState<LinhaHistorico[]>([]);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [usoAtual, setUsoAtual] = useState(uso);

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
          onPrecisoDeMais={onPrecisoDeMais}
        />
        <UsoDoMes usado={usoAtual.usado} limite={usoAtual.limite} onPrecisoDeMais={onPrecisoDeMais} />
      </div>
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
              <PainelDetalhe
                key={selecionada.id}
                linha={selecionada}
                carregar={carregarDetalhe}
                onFechar={() => setSelecionadoId(null)}
              />
            ) : undefined
          }
        />
      </Card>
      )}
    </div>
  );
}
