import type { X509Certificate } from "node:crypto";

/**
 * Leitor DER mínimo e estrito (só o necessário para o SubjectAltName ICP-Brasil).
 * Qualquer inconsistência de codificação lança; quem chama trata como "sem CNPJ".
 */
interface Tlv {
  tag: number;
  /** início do conteúdo */
  ini: number;
  /** fim do conteúdo (exclusivo) */
  fim: number;
}

function lerTlv(buf: Uint8Array, off: number, limite: number): Tlv {
  if (off + 2 > limite) throw new Error("DER truncado");
  const tag = buf[off]!;
  if ((tag & 0x1f) === 0x1f) throw new Error("DER: tag longa não suportada");
  let len = buf[off + 1]!;
  let ini = off + 2;
  if (len === 0x80) throw new Error("DER: comprimento indefinido");
  if (len > 0x80) {
    const n = len & 0x7f;
    if (n > 4 || ini + n > limite) throw new Error("DER: comprimento inválido");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[ini + i]!;
    ini += n;
  }
  const fim = ini + len;
  if (fim > limite) throw new Error("DER truncado");
  return { tag, ini, fim };
}

/** Filhos de um TLV construído; exige que preencham exatamente o conteúdo. */
function filhos(buf: Uint8Array, pai: Tlv): Tlv[] {
  if ((pai.tag & 0x20) === 0) throw new Error("DER: esperado tipo construído");
  const out: Tlv[] = [];
  let off = pai.ini;
  while (off < pai.fim) {
    const t = lerTlv(buf, off, pai.fim);
    out.push(t);
    off = t.fim;
  }
  if (off !== pai.fim) throw new Error("DER inconsistente");
  return out;
}

function igual(buf: Uint8Array, t: Tlv, esperado: readonly number[]): boolean {
  if (t.fim - t.ini !== esperado.length) return false;
  for (let i = 0; i < esperado.length; i++) if (buf[t.ini + i] !== esperado[i]) return false;
  return true;
}

const SEQ = 0x30;
const OID = 0x06;
const BOOL = 0x01;
const OCTET = 0x04;
const EXTENSIONS = 0xa3; // [3] EXPLICIT
const OTHER_NAME = 0xa0; // GeneralName [0] otherName
const EXPLICIT_0 = 0xa0;
const OID_SAN = [0x55, 0x1d, 0x11] as const; // 2.5.29.17
/** 2.16.76.1.3.3 — CNPJ da pessoa jurídica titular (DOC-ICP-04). */
const OID_ICP_CNPJ = [0x60, 0x4c, 0x01, 0x03, 0x03] as const;
/** Tipos de string aceitos para o valor do otherName: OCTET STRING, UTF8String, PrintableString, IA5String. */
const TIPOS_VALOR = new Set([OCTET, 0x0c, 0x13, 0x16]);

/**
 * CNPJs (OID 2.16.76.1.3.3) presentes no SubjectAltName do certificado. Lança se o DER
 * estiver malformado ou houver mais de uma extensão SubjectAltName.
 */
export function cnpjsDoCertificado(cert: X509Certificate): string[] {
  const buf = new Uint8Array(cert.raw);
  const raiz = lerTlv(buf, 0, buf.length);
  if (raiz.tag !== SEQ || raiz.fim !== buf.length) throw new Error("DER: certificado");
  const tbs = filhos(buf, raiz)[0];
  if (!tbs || tbs.tag !== SEQ) throw new Error("DER: tbsCertificate");
  const ext = filhos(buf, tbs).filter((t) => t.tag === EXTENSIONS);
  if (ext.length === 0) return [];
  if (ext.length > 1) throw new Error("DER: extensões");
  const [lista, ...sobra] = filhos(buf, ext[0]!);
  if (!lista || lista.tag !== SEQ || sobra.length) throw new Error("DER: extensões");

  const sans: Tlv[] = [];
  for (const e of filhos(buf, lista)) {
    if (e.tag !== SEQ) throw new Error("DER: extensão");
    const partes = filhos(buf, e);
    const [oid] = partes;
    const valor = partes[partes.length - 1];
    if (!oid || oid.tag !== OID || !valor || valor.tag !== OCTET) throw new Error("DER: extensão");
    if (partes.length === 3 && partes[1]!.tag !== BOOL) throw new Error("DER: extensão");
    if (partes.length < 2 || partes.length > 3) throw new Error("DER: extensão");
    if (igual(buf, oid, OID_SAN)) sans.push(valor);
  }
  if (sans.length === 0) return [];
  if (sans.length > 1) throw new Error("DER: SubjectAltName repetido");

  const san = sans[0]!;
  const gn = lerTlv(buf, san.ini, san.fim);
  if (gn.tag !== SEQ || gn.fim !== san.fim) throw new Error("DER: GeneralNames");
  const cnpjs: string[] = [];
  for (const nome of filhos(buf, gn)) {
    if (nome.tag !== OTHER_NAME) continue;
    const [tipo, explicito, ...resto] = filhos(buf, nome);
    if (!tipo || tipo.tag !== OID || !explicito || explicito.tag !== EXPLICIT_0 || resto.length) {
      throw new Error("DER: otherName");
    }
    if (!igual(buf, tipo, OID_ICP_CNPJ)) continue;
    const [v, ...mais] = filhos(buf, explicito);
    if (!v || mais.length || !TIPOS_VALOR.has(v.tag)) throw new Error("DER: valor do CNPJ");
    cnpjs.push(Buffer.from(buf.subarray(v.ini, v.fim)).toString("latin1"));
  }
  return cnpjs;
}
