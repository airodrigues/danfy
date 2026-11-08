"use client";

import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import s from "./styles.module.css";

function ehXml(f: File): boolean {
  return /\.xml$/i.test(f.name) || f.type === "text/xml" || f.type === "application/xml";
}

function formatarTamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${+(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function Dropzone({
  onArquivo,
  maxBytes,
  desabilitado = false,
  rotulo,
  dica,
  compacta = false,
}: {
  onArquivo: (f: File) => void;
  maxBytes: number;
  desabilitado?: boolean;
  rotulo: string;
  dica: string;
  compacta?: boolean;
}) {
  const t = useTranslations("Dropzone");
  const input = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const descId = useId();
  const erroId = useId();

  function aceitar(lista: FileList | File[] | null | undefined) {
    const arquivo = lista?.[0]; // só o primeiro
    if (!arquivo) return;
    if (!ehXml(arquivo)) return setErro(t("erroTipo"));
    if (arquivo.size > maxBytes) return setErro(t("erroTamanho", { max: formatarTamanho(maxBytes) }));
    setErro(null);
    onArquivo(arquivo);
  }

  function abrir() {
    if (!desabilitado) input.current?.click();
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      abrir();
    }
  }

  function aoSoltar(e: DragEvent) {
    e.preventDefault();
    setSobre(false);
    if (!desabilitado) aceitar(e.dataTransfer?.files);
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={desabilitado ? -1 : 0}
        aria-disabled={desabilitado}
        aria-describedby={erro ? `${descId} ${erroId}` : descId}
        className={compacta ? `${s.drop} ${s.dropCompacta}` : s.drop}
        data-ativo={sobre}
        onClick={abrir}
        onKeyDown={aoTeclar}
        onDragOver={(e) => {
          e.preventDefault();
          if (!desabilitado) setSobre(true);
        }}
        onDragLeave={() => setSobre(false)}
        onDrop={aoSoltar}
      >
        <Upload className={s.dropIcon} aria-hidden="true" />
        <strong>{rotulo}</strong>
        <span id={descId} className={s.dropDica}>
          {dica}
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept=".xml,.XML,text/xml,application/xml"
        className={s.inputOculto}
        tabIndex={-1}
        aria-hidden="true"
        disabled={desabilitado}
        onChange={(e) => {
          aceitar(e.target.files);
          e.target.value = "";
        }}
      />
      {erro ? (
        <p id={erroId} role="alert" className={s.dropErro}>
          {erro}
        </p>
      ) : null}
    </div>
  );
}
