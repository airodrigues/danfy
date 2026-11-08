import { obterDb, obterResolverSessao, obterStorage } from "../../../../../server/deps";
import { handlePdfGuardado } from "../../../../../server/web/pdf";

export const runtime = "nodejs";
export const preferredRegion = "gru1";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return handlePdfGuardado(id, { db: obterDb(), storage: obterStorage(), resolverSessao: obterResolverSessao() });
}
