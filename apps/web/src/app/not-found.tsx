/* Sem layout de idioma não há <Link> com locale; a navegação completa para /pt e /en é intencional. */
/* eslint-disable @next/next/no-html-link-for-pages */
import type { Metadata } from "next";
import "../ui/tokens/tokens.css";
import s from "../ui/public/pagina-erro.module.css";

export const metadata: Metadata = { title: "404 | Danfy", robots: { index: false } };

// Fora de /pt e /en (sem layout de idioma): página autônoma e bilíngue, com a marca em texto.
export default function NotFound() {
  return (
    <html lang="pt">
      <body>
        <main className={s.pagina}>
          <p className={s.marca}>Danfy</p>
          <p className={s.codigo}>404</p>
          <h1 className={s.titulo}>Página não encontrada / Page not found</h1>
          <p className={s.texto}>
            O endereço que você abriu não existe. / The address you opened does not exist.
          </p>
          <a href="/pt" className={s.link}>
            Voltar para o início
          </a>
          {" · "}
          <a href="/en" className={s.link}>
            Back to home
          </a>
        </main>
      </body>
    </html>
  );
}
