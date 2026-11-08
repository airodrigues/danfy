export interface Sessao {
  userId: string;
  orgId: string;
  email: string;
  isAdmin: boolean;
  aal: "aal1" | "aal2";
}

/** A implementação real (Supabase + service role) é montada em `deps.ts`. */
export type ResolverSessao = () => Promise<Sessao | null>;

export type Identidade =
  | { canal: "web"; tipo: "anon"; ipHash: string }
  | { canal: "web"; tipo: "usuario"; userId: string; orgId: string }
  | { canal: "api"; orgId: string; apiKeyId: string };
