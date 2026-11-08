import { obterSiteUrl } from "../../../../server/deps";
import { gerarOpenApi } from "../../../../server/http/openapi";
import { gerarColecaoPostman } from "../../../../server/http/postman";

export const runtime = "nodejs";
export const preferredRegion = "gru1";
export const maxDuration = 30;

export const GET = (): Response =>
  Response.json(gerarColecaoPostman(gerarOpenApi(obterSiteUrl())), {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Content-Disposition": 'attachment; filename="danfy.postman_collection.json"',
    },
  });
