import { cache } from "react";
import { obterResolverSessao } from "../deps";
import type { ResolverSessao } from "./session";

/**
 * Sessão resolvida uma única vez por requisição de renderização (layout + página compartilham o resultado,
 * sem repetir getUser e a consulta de vínculo). Só para layouts e páginas: Server Actions resolvem de novo.
 */
const sessaoDaRequisicao = cache(() => obterResolverSessao()());

export const resolverSessaoDaRequisicao: ResolverSessao = () => sessaoDaRequisicao();
