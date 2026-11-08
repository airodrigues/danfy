import { obterCronSecret, obterDb, obterStorage } from "../../../../server/deps";
import { comDeps } from "../../../../server/http/config";
import { executarRetencao, tratarCron } from "../../../../server/retention";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  return comDeps(
    req,
    () => ({ secret: obterCronSecret(), db: obterDb, storage: obterStorage }),
    // Banco e storage só são montados depois da autenticação.
    ({ secret, db, storage }) => tratarCron(req, secret, () => executarRetencao({ db: db(), storage: storage() }, new Date())),
  );
}
