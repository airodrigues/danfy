import { handleApiDanfse } from "../../../../server/api/danfse";
import { comDeps } from "../../../../server/http/config";
import { obterDeps } from "../../../../server/deps";

export const runtime = "nodejs";
export const preferredRegion = "gru1";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

export const POST = (req: Request): Promise<Response> => comDeps(req, obterDeps, (deps) => handleApiDanfse(req, deps));
// A API é para servidores: sem CORS. OPTIONS responde 405 (o Next responderia 204 por padrão).
export const OPTIONS = (): Response => new Response(null, { status: 405, headers: { Allow: "POST" } });
