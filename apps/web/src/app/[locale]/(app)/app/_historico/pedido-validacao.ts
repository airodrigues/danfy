export type CampoPedido = "volume" | "telefone" | "mensagem";

/** Mesmas regras do servidor (`server/quota-requests`), para dar retorno imediato no formulário. */
export function validarPedido(v: { volume: string; telefone: string; mensagem: string }): CampoPedido[] {
  const erros: CampoPedido[] = [];
  const n = Number(v.volume.trim());
  if (v.volume.trim() === "" || !Number.isInteger(n) || n < 1 || n > 10_000_000) erros.push("volume");
  if (v.telefone.trim() !== "" && !/^[0-9 +()-]{1,30}$/.test(v.telefone.trim())) erros.push("telefone");
  if (v.mensagem.trim().length > 1000) erros.push("mensagem");
  return erros;
}
