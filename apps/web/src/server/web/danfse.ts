import type { Locale } from "@danfy/core";
import { eq } from "drizzle-orm";
import { organizations } from "../db/schema";
import { gerarDanfse, type GerarDeps } from "../generation";
import { respostaErro } from "../http/errors";
import { lerEntrada } from "../http/input";
import { negociarLocale } from "../http/locale";
import { novoRequestId } from "../http/request-id";
import { cabecalhosDeCota, contentDispositionPdf, cotaDoErro } from "../http/resposta";
import { hashIp, ipDaRequisicao } from "../identity/ip";
import type { Identidade, ResolverSessao } from "../identity/session";
import { lerSettings } from "../settings";

export interface WebDanfseDeps extends GerarDeps {
  resolverSessao: ResolverSessao;
  turnstile: (token: string | undefined, ip: string | null) => Promise<void>;
  ipSecret: string;
}

/** Balde fixo para anônimos sem IP determinável: continuam limitados em vez de rejeitados. */
const IP_DESCONHECIDO = "desconhecido";

/** Rota do próprio site: sem CORS (os cabeçalhos X-Danfy-* só são legíveis na mesma origem). */
export async function handleWebDanfse(req: Request, deps: WebDanfseDeps): Promise<Response> {
  const requestId = novoRequestId();
  const idiomaCliente = req.headers.get("x-danfy-locale") ?? req.headers.get("accept-language");
  let locale: Locale = negociarLocale(idiomaCliente);
  try {
    if (req.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST", "X-Request-Id": requestId } });
    }
    const sessao = await deps.resolverSessao();
    const cfg = await lerSettings(deps.db);
    const entrada = await lerEntrada(req, cfg.xml_tamanho_max);

    let identidade: Identidade;
    if (sessao) {
      identidade = { canal: "web", tipo: "usuario", userId: sessao.userId, orgId: sessao.orgId };
      if (!idiomaCliente) {
        const [org] = await deps.db
          .select({ idioma: organizations.idiomaPadrao })
          .from(organizations)
          .where(eq(organizations.id, sessao.orgId));
        locale = negociarLocale(null, org?.idioma === "en" ? "en" : "pt");
      }
    } else {
      const ip = ipDaRequisicao(req.headers);
      await deps.turnstile(entrada.turnstileToken, ip);
      identidade = { canal: "web", tipo: "anon", ipHash: hashIp(ip ?? IP_DESCONHECIDO, deps.ipSecret) };
    }

    const r = await gerarDanfse(deps, {
      identidade,
      xml: entrada.xml,
      ...(entrada.eventoXml ? { eventoXml: entrada.eventoXml } : {}),
      ...(entrada.situacao ? { situacao: entrada.situacao } : {}),
      ...(entrada.canhoto !== undefined ? { canhoto: entrada.canhoto } : {}),
      requestId,
    });

    const { pdf, metadados } = r.resultado;
    return new Response(pdf as BodyInit, {
      status: 200,
      headers: {
        ...cabecalhosDeCota(r.cota.limite, r.cota.restante),
        "X-Request-Id": requestId,
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDispositionPdf(metadados.chave),
        "X-Danfy-Render-Id": r.renderId ?? "",
        // Só para o analytics do próprio site distinguir anônimo de logado (sem dado pessoal).
        "X-Danfy-Canal": sessao ? "web" : "anonimo",
        "X-Danfy-Numero": encodeURIComponent(metadados.numero),
        "X-Danfy-Prestador": encodeURIComponent(metadados.prestadorNome),
        "X-Danfy-Valor-Centavos":
          metadados.valorLiquidoCentavos === undefined ? "" : String(metadados.valorLiquidoCentavos),
        "X-Danfy-Situacao": r.resultado.situacao,
        "X-Danfy-Tp-Amb": String(metadados.tpAmb),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const cab = cotaDoErro(e);
    return respostaErro(e, { locale, requestId, ...(cab ? { cabecalhos: cab } : {}) });
  }
}
