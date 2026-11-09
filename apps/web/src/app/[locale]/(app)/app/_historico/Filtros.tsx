"use client";

import "../../../../../ui/app/ui5-init";
import { Button } from "@ui5/webcomponents-react/Button";
import { DatePicker } from "@ui5/webcomponents-react/DatePicker";
import { Input } from "@ui5/webcomponents-react/Input";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { intervaloValido } from "../../../../../server/renders/periodo";
import { usePathname, useRouter } from "../../../../../i18n/navigation";
import { paraQuery, temFiltros, type FiltrosUrl } from "./filtros-url";
import s from "./historico.module.css";

type Periodo = "7d" | "30d" | "90d";

/** Cópia do filtro sem a chave informada (com exactOptionalPropertyTypes não se atribui undefined). */
function sem(f: FiltrosUrl, chave: "q" | "status" | "canal" | "cursor"): FiltrosUrl {
  const c = { ...f };
  delete c[chave];
  return c;
}

/** Filtros do histórico; cada mudança vai para a URL (e zera o cursor). */
export function Filtros({ filtros }: { filtros: FiltrosUrl }) {
  const t = useTranslations("Historico.filtros");
  const th = useTranslations("Historico");
  const router = useRouter();
  const pathname = usePathname();
  const [busca, setBusca] = useState(filtros.q ?? "");
  const [custom, setCustom] = useState(typeof filtros.periodo === "object");
  const [de, setDe] = useState(typeof filtros.periodo === "object" ? filtros.periodo.de : "");
  const [ate, setAte] = useState(typeof filtros.periodo === "object" ? filtros.periodo.ate : "");
  const intervaloErrado = custom && de !== "" && ate !== "" && !intervaloValido(de, ate);

  function aplicarIntervalo(novoDe: string, novoAte: string) {
    if (novoDe && novoAte && intervaloValido(novoDe, novoAte)) aplicar({ ...filtros, periodo: { de: novoDe, ate: novoAte } });
  }

  function aplicar(novo: FiltrosUrl) {
    const query = paraQuery(sem(novo, "cursor"));
    router.replace({ pathname, query } as never);
  }

  function buscar() {
    const resto = sem(filtros, "q");
    aplicar(busca.trim() ? { ...resto, q: busca.trim() } : resto);
  }

  const periodo = custom ? "custom" : typeof filtros.periodo === "string" ? filtros.periodo : "30d";
  return (
    <form
      className={s.filtros}
      role="search"
      aria-label={t("rotulo")}
      onSubmit={(e) => {
        e.preventDefault();
        buscar();
      }}
    >
      <Select
        accessibleName={t("periodo")}
        onChange={(e) => {
          const v = e.detail.selectedOption.value;
          if (v === "custom") {
            setCustom(true);
            return;
          }
          setCustom(false);
          aplicar({ ...filtros, periodo: v as Periodo });
        }}
      >
        {(["7d", "30d", "90d"] as const).map((p) => (
          <Option key={p} value={p} selected={periodo === p}>
            {t(`p${p}`)}
          </Option>
        ))}
        <Option value="custom" selected={periodo === "custom"}>
          {t("personalizado")}
        </Option>
      </Select>
      {custom ? (
        <>
          <DatePicker
            accessibleName={t("de")}
            placeholder={t("de")}
            valueFormat="yyyy-MM-dd"
            formatPattern="yyyy-MM-dd"
            value={de}
            valueState={intervaloErrado ? "Negative" : "None"}
            onChange={(e) => {
              setDe(e.detail.value);
              aplicarIntervalo(e.detail.value, ate);
            }}
          />
          <DatePicker
            accessibleName={t("ate")}
            placeholder={t("ate")}
            valueFormat="yyyy-MM-dd"
            formatPattern="yyyy-MM-dd"
            value={ate}
            valueState={intervaloErrado ? "Negative" : "None"}
            onChange={(e) => {
              setAte(e.detail.value);
              aplicarIntervalo(de, e.detail.value);
            }}
          />
          {intervaloErrado ? (
            <span role="alert" className={s.erroDica}>
              {t("intervaloInvalido")}
            </span>
          ) : null}
        </>
      ) : null}
      <Select
        accessibleName={t("status")}
        onChange={(e) => {
          const v = e.detail.selectedOption.value;
          const resto = sem(filtros, "status");
          aplicar(v === "sucesso" || v === "erro" ? { ...resto, status: v } : resto);
        }}
      >
        <Option value="" selected={!filtros.status}>
          {t("status")}: {t("todos")}
        </Option>
        <Option value="sucesso" selected={filtros.status === "sucesso"}>
          {th("status.sucesso")}
        </Option>
        <Option value="erro" selected={filtros.status === "erro"}>
          {th("status.erro")}
        </Option>
      </Select>
      <Select
        accessibleName={t("canal")}
        onChange={(e) => {
          const v = e.detail.selectedOption.value;
          const resto = sem(filtros, "canal");
          aplicar(v === "web" || v === "api" ? { ...resto, canal: v } : resto);
        }}
      >
        <Option value="" selected={!filtros.canal}>
          {t("canal")}: {t("todos")}
        </Option>
        <Option value="web" selected={filtros.canal === "web"}>
          {th("canal.web")}
        </Option>
        <Option value="api" selected={filtros.canal === "api"}>
          {th("canal.api")}
        </Option>
      </Select>
      <Input
        className={s.busca}
        type="Search"
        accessibleName={t("busca")}
        placeholder={t("buscaPlaceholder")}
        value={busca}
        onInput={(e) => setBusca((e.target as unknown as { value: string }).value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") buscar();
        }}
      />
      <Button design="Emphasized" onClick={buscar}>
        {t("busca")}
      </Button>
      {temFiltros(filtros) ? (
        <Button
          design="Transparent"
          onClick={() => {
            setBusca("");
            router.replace({ pathname } as never);
          }}
        >
          {t("limpar")}
        </Button>
      ) : null}
    </form>
  );
}
