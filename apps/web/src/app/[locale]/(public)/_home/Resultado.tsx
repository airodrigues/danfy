"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, ButtonAnchor } from "../../../../ui/public/Button";
import { PdfPreview } from "../../../../ui/public/PdfPreview";
import { Tag } from "../../../../ui/public/Tag";
import s from "./home.module.css";

export interface MetaResultado {
  numero: string;
  prestador: string;
  valorCentavos: number | undefined;
  situacao: string;
  tpAmb: string;
}

export function nomeArquivo(numero: string): string {
  const digitos = numero.replace(/\D/g, "");
  return digitos ? `DANFSe-${digitos}.pdf` : "DANFSe.pdf";
}

export function Resultado({
  pdf,
  meta,
  contador,
  onOutro,
}: {
  pdf: Uint8Array;
  meta: MetaResultado;
  contador: string | null;
  onOutro: () => void;
}) {
  const t = useTranslations("Resultado");
  const locale = useLocale();
  const [href, setHref] = useState<string | undefined>(undefined);

  // A Blob URL vive só enquanto o resultado estiver na tela; "Gerar outro" desmonta e revoga.
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, [pdf]);

  const valor =
    meta.valorCentavos === undefined
      ? null
      : new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en", { style: "currency", currency: "BRL" }).format(
          meta.valorCentavos / 100,
        );

  return (
    <div className={s.resultado}>
      <div className={s.linhaTopo}>
        <Tag tom="sucesso">✓ {t("assinatura")}</Tag>
        {meta.tpAmb === "2" ? <Tag tom="info">{t("homologacao")}</Tag> : null}
        {meta.situacao === "cancelada" ? <Tag tom="erro">{t("cancelada")}</Tag> : null}
        {meta.situacao === "substituida" ? <Tag tom="neutro">{t("substituida")}</Tag> : null}
        <span className={s.espaco} />
        {contador ? <span className={s.contador}>{contador}</span> : null}
      </div>
      <p className={s.resumo}>
        <strong>{t("numero", { numero: meta.numero })}</strong>
        {meta.prestador ? <> · <span>{meta.prestador}</span></> : null}
        {valor ? <> · <strong>{valor}</strong></> : null}
      </p>
      <PdfPreview fonte={pdf} titulo={t("previa", { numero: meta.numero })} />
      <div className={s.acoes}>
        <ButtonAnchor href={href} download={nomeArquivo(meta.numero)}>
          <Download size={16} aria-hidden="true" /> {t("baixar")}
        </ButtonAnchor>
        <Button variante="secundario" onClick={onOutro}>
          {t("outro")}
        </Button>
      </div>
    </div>
  );
}
