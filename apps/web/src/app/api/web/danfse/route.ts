import { comDeps } from "../../../../server/http/config";
import { obterDepsWeb } from "../../../../server/deps";
import { handleWebDanfse } from "../../../../server/web/danfse";

export const runtime = "nodejs";
export const preferredRegion = "gru1";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

export const POST = (req: Request): Promise<Response> => comDeps(req, obterDepsWeb, (deps) => handleWebDanfse(req, deps));
// Rota do próprio site: sem CORS. OPTIONS responde 405 (o Next responderia 204 por padrão).
export const OPTIONS = (): Response => new Response(null, { status: 405, headers: { Allow: "POST" } });
