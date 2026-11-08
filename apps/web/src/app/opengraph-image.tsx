import { ImageResponse } from "next/og";

export const alt = "Danfy — DANFSe · NFS-e Nacional";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Só texto (a marca é o nome), com as cores do tema claro de tokens.css.
// O ImageResponse não resolve var(--dfy-*): os valores abaixo espelham os tokens.
const COR = { fundo: "#f5f6f7", texto: "#1d2d3e", suave: "#556b82", primaria: "#0070f2" };

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 96,
          background: COR.fundo,
          color: COR.texto,
          fontFamily: "sans-serif",
          borderLeft: `24px solid ${COR.primaria}`,
        }}
      >
        <div style={{ fontSize: 160, fontWeight: 700, color: COR.primaria, lineHeight: 1 }}>Danfy</div>
        <div style={{ fontSize: 48, marginTop: 32, fontWeight: 600 }}>DANFSe · NFS-e Nacional</div>
        <div style={{ fontSize: 32, marginTop: 16, color: COR.suave }}>XML → PDF · NT-008 v1.02</div>
      </div>
    ),
    size,
  );
}
