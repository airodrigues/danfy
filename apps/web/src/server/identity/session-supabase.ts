import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { log } from "../log";
import { memberships, profiles } from "../db/schema";
import type { ResolverSessao } from "./session";

/** Subconjunto estrutural do cliente do Supabase usado aqui (permite simular nos testes). */
export interface SupabaseAuthLike {
  auth: {
    getUser(): Promise<{ data: { user: { id: string; email?: string | null } | null }; error: unknown }>;
    mfa: {
      getAuthenticatorAssuranceLevel(): Promise<{ data: { currentLevel: string | null } | null; error: unknown }>;
    };
  };
}

/**
 * Sessão real: `getUser()` valida o JWT no Auth (nunca confiar em `getSession` sem validação), depois
 * perfil e organização pelo banco. v1: uma organização por usuário; se houver várias, vale a de dono.
 */
export function criarResolverSessao(deps: {
  supabase: () => SupabaseAuthLike | Promise<SupabaseAuthLike>;
  db: Db;
}): ResolverSessao {
  return async () => {
    try {
      const supabase = await deps.supabase();
      const { data, error } = await supabase.auth.getUser();
      const user = data?.user;
      if (error || !user) return null;

      const [membro] = await deps.db
        .select({ orgId: memberships.orgId })
        .from(memberships)
        .where(eq(memberships.userId, user.id))
        // owner primeiro (o enum ordena pela declaração: owner, admin, member)
        .orderBy(asc(memberships.papel))
        .limit(1);
      if (!membro) return null;

      const [perfil] = await deps.db
        .select({ admin: profiles.isPlatformAdmin })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);

      const nivel = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      return {
        userId: user.id,
        orgId: membro.orgId,
        email: user.email ?? "",
        isAdmin: perfil?.admin ?? false,
        aal: nivel.data?.currentLevel === "aal2" ? "aal2" : "aal1",
      };
    } catch {
      // Sem PII: nem e-mail nem mensagem do erro.
      log.erro("sessao_falhou", { motivo: "RESOLVER_SESSAO" });
      return null;
    }
  };
}
