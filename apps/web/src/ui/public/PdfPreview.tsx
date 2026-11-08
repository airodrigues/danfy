"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { carregarPdfJs } from "./pdfjs";
import s from "./styles.module.css";

type Estado = "carregando" | "pronto" | "erro";

/** Desenha a página 1 do PDF num canvas branco, ajustada à largura do contêiner. */
export function PdfPreview({ fonte, titulo }: { fonte: Uint8Array | string; titulo: string }) {
  const t = useTranslations("Preview");
  const canvas = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<Estado>("carregando");

  useEffect(() => {
    let cancelado = false;
    let tarefa: { cancel(): void } | undefined;
    let doc: { destroy(): Promise<void> } | undefined;
    setEstado("carregando");

    (async () => {
      try {
        const pdfjs = await carregarPdfJs();
        // pdf.js transfere o buffer ao worker; passamos uma cópia.
        const origem = typeof fonte === "string" ? { url: fonte } : { data: fonte.slice() };
        const carga = pdfjs.getDocument(origem);
        doc = carga;
        const pdf = await carga.promise;
        if (cancelado) return;
        const pagina = await pdf.getPage(1);
        const el = canvas.current;
        if (cancelado || !el) return;
        const base = pagina.getViewport({ scale: 1 });
        const largura = caixa.current?.clientWidth || base.width;
        const escala = (largura / base.width) * (window.devicePixelRatio || 1);
        const vp = pagina.getViewport({ scale: escala });
        el.width = Math.floor(vp.width);
        el.height = Math.floor(vp.height);
        const ctx = el.getContext("2d");
        if (!ctx) throw new Error("canvas indisponível");
        const render = pagina.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" });
        tarefa = render;
        await render.promise;
        if (cancelado) return;
        el.dataset.paginas = String(pdf.numPages);
        el.dataset.pagina = "1";
        el.dataset.pronto = "true";
        setEstado("pronto");
      } catch {
        if (!cancelado) setEstado("erro");
      }
    })();

    return () => {
      cancelado = true;
      tarefa?.cancel();
      void doc?.destroy();
    };
  }, [fonte]);

  return (
    <div ref={caixa} className={s.preview}>
      {estado === "carregando" ? (
        <p role="status" className={s.previewEstado}>
          {t("carregando")}
        </p>
      ) : null}
      {estado === "erro" ? (
        <p role="alert" className={`${s.previewEstado} ${s.previewErro}`}>
          {t("erro")}
        </p>
      ) : null}
      <canvas
        ref={canvas}
        title={titulo}
        role="img"
        aria-label={titulo}
        className={s.previewCanvas}
        hidden={estado !== "pronto"}
      />
    </div>
  );
}
