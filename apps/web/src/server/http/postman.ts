import type { OpenAPIObject } from "./openapi";

const AUTH = { key: "Authorization", value: "Bearer {{apiKey}}", type: "text" } as const;

export function gerarColecaoPostman(openapi: OpenAPIObject): object {
  const url = {
    raw: "{{baseUrl}}/api/v1/danfse",
    host: ["{{baseUrl}}"],
    path: ["api", "v1", "danfse"],
  };
  const info = openapi.info as { title: string; description?: string };
  return {
    info: {
      name: info.title,
      description: info.description ?? "",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [
      { key: "baseUrl", value: openapi.servers[0]?.url ?? "", type: "string" },
      { key: "apiKey", value: "", type: "string" },
    ],
    item: [
      {
        name: "PDF (multipart)",
        request: {
          method: "POST",
          header: [AUTH],
          body: {
            mode: "formdata",
            formdata: [
              { key: "xml", type: "file", src: "" },
              { key: "situacao", type: "text", value: "normal", disabled: true },
              { key: "canhoto", type: "text", value: "false", disabled: true },
            ],
          },
          url,
        },
      },
      {
        name: "JSON (application/xml)",
        request: {
          method: "POST",
          header: [
            AUTH,
            { key: "Content-Type", value: "application/xml", type: "text" },
            { key: "Accept", value: "application/json", type: "text" },
          ],
          body: { mode: "raw", raw: '<?xml version="1.0" encoding="UTF-8"?>\n<!-- cole aqui o XML da NFS-e -->' },
          url,
        },
      },
    ],
  };
}
