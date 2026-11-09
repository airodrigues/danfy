import { mensagem, type ErrorCode } from "@danfy/core";
import { z } from "zod";
import { ErroSchema, RespostaJsonSchema, SituacaoSchema } from "./contract";

// Decisão: o próprio `z.toJSONSchema` do Zod 4 (draft 2020-12, compatível com o JSON Schema do OpenAPI 3.1)
// alimenta um documento montado à mão. Evita uma dependência de terceiros acoplada à versão do Zod.

type Json = Record<string, unknown>;

export interface OpenAPIObject {
  openapi: string;
  info: Json;
  servers: { url: string; description?: string }[];
  paths: Record<string, Json>;
  components: {
    schemas: Record<string, Json>;
    securitySchemes: Record<string, Json>;
    headers: Record<string, Json>;
  };
  security: Record<string, string[]>[];
}

function schema(s: z.ZodType): Json {
  const bruto = z.toJSONSchema(s, { target: "draft-2020-12", io: "output" }) as Json;
  delete bruto["$schema"];
  return bruto;
}

const EXEMPLOS: Record<ErrorCode, { status: number; detalhes: Json }> = {
  NAO_AUTENTICADO: { status: 401, detalhes: {} },
  ARQUIVO_GRANDE: { status: 413, detalhes: { maxBytes: 1048576 } },
  XML_MALFORMADO: { status: 422, detalhes: {} },
  TIPO_NAO_SUPORTADO: { status: 422, detalhes: { motivo: "DPS" } },
  XSD_INVALIDO: { status: 422, detalhes: {} },
  ASSINATURA_INVALIDA: { status: 422, detalhes: {} },
  EVENTO_INVALIDO: { status: 422, detalhes: {} },
  LIMITE_EXCEDIDO: { status: 429, detalhes: { escopo: "mes", limite: 100, retryAfterSegundos: 86400 } },
  ERRO_RENDERIZACAO: { status: 500, detalhes: {} },
  ERRO_INTERNO: { status: 500, detalhes: {} },
};

const DESCRICAO_STATUS: Record<number, string> = {
  401: "Chave de API ausente, inválida ou revogada.",
  413: "XML maior que o limite configurado (padrão 1 MiB).",
  422: "XML recusado (malformado, tipo não suportado, XSD, assinatura ou evento inválido).",
  429: "Limite de uso excedido; veja Retry-After.",
  500: "Falha interna ou de renderização.",
};

function respostasDeErro(): Record<string, Json> {
  const porStatus: Record<number, Record<string, Json>> = {};
  for (const [codigo, { status, detalhes }] of Object.entries(EXEMPLOS) as [ErrorCode, (typeof EXEMPLOS)[ErrorCode]][]) {
    (porStatus[status] ??= {})[codigo] = {
      summary: codigo,
      value: { codigo, mensagem: mensagem(codigo, "pt", detalhes), detalhes },
    };
  }
  const out: Record<string, Json> = {};
  for (const [status, examples] of Object.entries(porStatus)) {
    const cabecalhos: Json = { "X-Request-Id": { $ref: "#/components/headers/XRequestId" } };
    if (status === "429") {
      cabecalhos["Retry-After"] = {
        description: "Segundos até poder tentar de novo.",
        schema: { type: "integer", minimum: 0 },
      };
      cabecalhos["X-Danfy-Quota-Limit"] = { $ref: "#/components/headers/QuotaLimit" };
      cabecalhos["X-Danfy-Quota-Remaining"] = { $ref: "#/components/headers/QuotaRemaining" };
    }
    out[status] = {
      description: DESCRICAO_STATUS[Number(status)] ?? "Erro",
      headers: cabecalhos,
      content: { "application/json": { schema: { $ref: "#/components/schemas/Erro" }, examples } },
    };
  }
  return out;
}

export function gerarOpenApi(siteUrl = "https://danfy.com.br"): OpenAPIObject {
  const situacao = { $ref: "#/components/schemas/Situacao" };
  const canhoto = { type: "boolean", description: "Inclui o canhoto. Padrão: preferência da organização." };
  return {
    openapi: "3.1.0",
    info: {
      title: "Danfy API",
      version: "1.0.0",
      description: "Gera o DANFSe (PDF) a partir do XML da NFS-e do Padrão Nacional. O XML nunca é armazenado.",
    },
    servers: [{ url: siteUrl }],
    security: [{ bearerAuth: [] }],
    paths: {
      "/api/v1/danfse": {
        post: {
          operationId: "gerarDanfse",
          summary: "Gera o DANFSe",
          description:
            "Envie o XML por multipart (campo `xml`) ou como corpo `application/xml`. Com `Accept: application/json` a resposta traz o PDF em base64 e um link assinado de 300 s.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "situacao", in: "query", required: false, description: "Somente com corpo application/xml.", schema: situacao },
            { name: "canhoto", in: "query", required: false, description: "Somente com corpo application/xml.", schema: canhoto },
            { name: "Accept-Language", in: "header", required: false, description: "pt* ou en; define o idioma das mensagens.", schema: { type: "string" } },
          ],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["xml"],
                  properties: {
                    // format: binary faz as ferramentas (Scalar, Postman) tratarem o campo como arquivo.
                    xml: {
                      type: "string",
                      format: "binary",
                      contentMediaType: "application/xml",
                      description: "Arquivo XML da NFS-e. Com curl: --form 'xml=@nota.xml'.",
                    },
                    evento: {
                      type: "string",
                      format: "binary",
                      contentMediaType: "application/xml",
                      description:
                        "Arquivo XML do evento (cancelamento/substituição), opcional. Com curl: --form 'evento=@evento.xml'.",
                    },
                    situacao,
                    canhoto,
                  },
                },
              },
              "application/xml": { schema: { type: "string", description: "XML da NFS-e." } },
            },
          },
          responses: {
            "200": {
              description: "DANFSe gerado.",
              headers: {
                "X-Request-Id": { $ref: "#/components/headers/XRequestId" },
                "X-Danfy-Quota-Limit": { $ref: "#/components/headers/QuotaLimit" },
                "X-Danfy-Quota-Remaining": { $ref: "#/components/headers/QuotaRemaining" },
                "Content-Disposition": {
                  description: 'attachment; filename="DANFSe-<chave>.pdf"',
                  schema: { type: "string" },
                },
              },
              content: {
                "application/pdf": { schema: { type: "string", contentMediaType: "application/pdf" } },
                "application/json": { schema: { $ref: "#/components/schemas/RespostaJson" } },
              },
            },
            ...respostasDeErro(),
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Chave de API `dfy_live_...` criada em Chaves de API.",
        },
      },
      schemas: {
        Situacao: schema(SituacaoSchema),
        RespostaJson: schema(RespostaJsonSchema),
        Erro: schema(ErroSchema),
      },
      headers: {
        XRequestId: { description: "Identificador da requisição, para suporte.", schema: { type: "string" } },
        QuotaLimit: { description: "Limite do período.", schema: { type: "integer" } },
        QuotaRemaining: { description: "Gerações restantes no período.", schema: { type: "integer" } },
      },
    },
  };
}
