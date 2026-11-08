// Logger seguro: o tipo CamposLog impede, em tempo de compilação, registrar
// qualquer coisa além destes campos (nunca XML, nome de arquivo ou mensagens
// de erros de terceiros).
export type CamposLog = {
  requestId?: string;
  canal?: string;
  codigo?: string;
  duracaoMs?: number;
  xmlSha256?: string;
  orgId?: string;
  userId?: string;
  motivo?: string;
};

function escrever(nivel: "info" | "erro", evento: string, campos: CamposLog): void {
  const { requestId, canal, codigo, duracaoMs, xmlSha256, orgId, userId, motivo } = campos;
  // Copia só as chaves conhecidas, mesmo que o objeto traga extras em runtime.
  const linha = { nivel, evento, requestId, canal, codigo, duracaoMs, xmlSha256, orgId, userId, motivo };
  console.log(JSON.stringify(linha));
}

export const log = {
  info: (evento: string, campos: CamposLog = {}): void => escrever("info", evento, campos),
  erro: (evento: string, campos: CamposLog = {}): void => escrever("erro", evento, campos),
};
