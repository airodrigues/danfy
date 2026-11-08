import { gerarOpenApi } from "../../../../server/http/openapi";

export const runtime = "nodejs";
export const preferredRegion = "gru1";
export const maxDuration = 30;

export const GET = (): Response =>
  Response.json(gerarOpenApi(), { headers: { "Cache-Control": "public, max-age=3600" } });
