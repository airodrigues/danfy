import { tratarCallback } from "../../../server/auth/callback";
import { trocarCodigoPorSessao } from "../../../server/deps";

export const runtime = "nodejs";

export async function GET(req: Request): Promise<Response> {
  return tratarCallback(req, { trocarCodigo: trocarCodigoPorSessao });
}
