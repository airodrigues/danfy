import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["pt", "en"],
  defaultLocale: "pt",
  localePrefix: "always",
  // Só as páginas públicas têm pathname traduzido. /app e /admin são fixos.
  pathnames: {
    "/": "/",
    "/privacidade": { pt: "/privacidade", en: "/privacy" },
    "/termos": { pt: "/termos", en: "/terms" },
    "/entrar": { pt: "/entrar", en: "/sign-in" },
    "/cadastro": { pt: "/cadastro", en: "/sign-up" },
    "/recuperar-senha": { pt: "/recuperar-senha", en: "/reset-password" },
    "/recuperar-senha/nova": { pt: "/recuperar-senha/nova", en: "/reset-password/new" },
    "/docs/api": "/docs/api",
    // Área logada: caminhos fixos, sem tradução.
    // Página de serviço para concluir uma exclusão de conta interrompida (fixa, fora de /app).
    "/concluir-exclusao": "/concluir-exclusao",
    "/app": "/app",
    "/app/chaves": "/app/chaves",
    "/app/configuracoes": "/app/configuracoes",
    "/app/perfil": "/app/perfil",
    "/app/geracoes/[id]": "/app/geracoes/[id]",
    // Administração da plataforma: caminhos fixos.
    "/admin": "/admin",
    "/admin/mfa": "/admin/mfa",
    "/admin/limites": "/admin/limites",
    "/admin/organizacoes": "/admin/organizacoes",
    "/admin/pedidos": "/admin/pedidos",
    "/admin/auditoria": "/admin/auditoria",
  },
});

export type Locale = (typeof routing.locales)[number];
