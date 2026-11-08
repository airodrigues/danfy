// Anonimização de XMLs reais (NFS-e e evento) para fixtures versionadas.
// Nenhum valor original é impresso: erros e vazamentos citam só nomes de elemento/atributo.

import { DOMParser, XMLSerializer, type Document, type Element } from "@xmldom/xmldom";

/** Elementos cujo texto é público/estrutural (códigos, descrições de tabelas, números de série). Mantidos e fora da verificação de vazamento. */
export const ESTRUTURAIS = new Set([
  "cLocEmi", "cLocIncid", "cLocPrestacao", "cLocalidadeIncid", "cMun", "cPais", "cPaisPrestacao", "UF",
  "xLocEmi", "xLocPrestacao", "xLocIncid", "xLocalidadeIncid", "xTribNac", "xTribMun", "xNBS",
  "cTribNac", "cTribMun", "cNBS", "cIndOp", "cClassTrib", "CST", "tribISSQN", "tpRetISSQN", "tpRetPisCofins",
  "nNFSe", "nDPS", "serie", "cStat", "ambGer", "tpAmb", "tpEmis", "procEmi", "tpEmit", "opSimpNac", "regEspTrib",
  "finNFSe", "indFinal", "indDest", "mdPrestacao", "vincPrest", "tpMoeda", "mecAFComexP", "mecAFComexT",
  "movTempBens", "mdic", "xDesc", "cMotivo", "nSeqEvento", "dCompet", "dhProc", "dhEmi", "dhEvento",
  "xEstProvReg", "cNaoNIF", "regApTribSN", "cPaisResult",
]);

/** Atributos estruturais (namespaces, versões, algoritmos). */
function atributoEstrutural(nome: string): boolean {
  return nome === "xmlns" || nome.startsWith("xmlns:") || nome === "versao" || nome === "Algorithm";
}

const DECIMAL = /^-?\d+\.\d+$/;
const DATA = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)?)?$/;

const DOCS = new Set(["CNPJ", "CPF", "CNPJAutor", "CPFAutor"]);
const TEXTO_GENERICO = new Set([
  "xDescServ", "xInfComp", "xPed", "xItemPed", "xOutInf", "docRef", "idDocTec", "cObra", "inscImobFisc",
  "xMotivo", "X509SubjectName", "X509IssuerName",
]);
const BASE64 = new Set(["X509Certificate", "SignatureValue", "DigestValue"]);

// ---------------------------------------------------------------- documentos fictícios

function dvMod11(digitos: string, pesos: number[]): number {
  let s = 0;
  for (let i = 0; i < digitos.length; i++) s += Number(digitos[i]) * pesos[i]!;
  const r = s % 11;
  return r < 2 ? 0 : 11 - r;
}

export function cnpjValido(cnpj: string): boolean {
  if (!/^\d{14}$/.test(cnpj)) return false;
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [6, ...p1];
  return dvMod11(cnpj.slice(0, 12), p1) === Number(cnpj[12]) && dvMod11(cnpj.slice(0, 13), p2) === Number(cnpj[13]);
}

export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf)) return false;
  const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [11, ...p1];
  return dvMod11(cpf.slice(0, 9), p1) === Number(cpf[9]) && dvMod11(cpf.slice(0, 10), p2) === Number(cpf[10]);
}

function cnpjFicticio(i: number): string {
  const base = String(11_111_111 * ((i % 8) + 1) + Math.floor(i / 8)).padStart(8, "0").slice(-8) + "0001";
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = dvMod11(base, p1);
  const d2 = dvMod11(base + d1, [6, ...p1]);
  return `${base}${d1}${d2}`;
}

function cpfFicticio(i: number): string {
  const base = String(111_111_111 * ((i % 8) + 1) + Math.floor(i / 8)).padStart(9, "0").slice(-9);
  const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = dvMod11(base, p1);
  const d2 = dvMod11(base + d1, [11, ...p1]);
  return `${base}${d1}${d2}`;
}

// ---------------------------------------------------------------- geradores determinísticos

/** PRNG determinístico (mulberry32); a semente é fixa e independe dos dados originais. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repete `base` até `len` caracteres, sem espaço nas pontas (padrões TSString do XSD). */
function preencher(base: string, len: number): string {
  if (len <= 0) return "";
  let s = base;
  while (s.length < len) s += " " + base;
  s = s.slice(0, len);
  if (s.startsWith(" ")) s = "X" + s.slice(1);
  if (s.endsWith(" ")) s = s.slice(0, -1) + "X";
  return s;
}

function digitos(len: number, rnd: () => number, primeiroNaoZero = true): string {
  let s = "";
  for (let i = 0; i < len; i++) {
    const d = Math.floor(rnd() * 10);
    s += String(i === 0 && primeiroNaoZero && d === 0 ? 1 : d);
  }
  return s;
}

/** Estado compartilhado entre os arquivos de uma execução (nota + evento usam a mesma chave fictícia). */
export class Anonimizador {
  private readonly docs = new Map<string, string>();
  private readonly chaves = new Map<string, string>();
  private readonly rnd = prng(0x0da2f7);
  private contDocs = 0;
  private contEmail = 0;

  private mapDoc(orig: string): string {
    let novo = this.docs.get(orig);
    if (novo) return novo;
    do {
      novo = orig.length === 11 ? cpfFicticio(this.contDocs++) : orig.length === 14 && /^\d+$/.test(orig)
        ? cnpjFicticio(this.contDocs++)
        : preencher("NIFFICTICIO", orig.length);
    } while (novo === orig);
    this.docs.set(orig, novo);
    return novo;
  }

  /** cLocEmi(7)+ambGer(1)+tpInsc(1)+inscFed(14)+nNFSe(13)+AAMM(4)+cNum(9)+DV(1). */
  private mapChave(orig: string): string {
    let nova = this.chaves.get(orig);
    if (nova) return nova;
    const inscFed = orig.slice(9, 23);
    const tpInsc = orig[8];
    const inscNova =
      tpInsc === "1" && inscFed.startsWith("000") ? "000" + this.mapDoc(inscFed.slice(3)) : this.mapDoc(inscFed);
    const sem = orig.slice(0, 9) + inscNova + orig.slice(23, 40) + digitos(9, this.rnd);
    const pesos = Array.from({ length: 49 }, (_, i) => 2 + ((48 - i) % 8));
    nova = sem + String(dvMod11(sem, pesos));
    this.chaves.set(orig, nova);
    return nova;
  }

  private textoNovo(el: Element, valor: string): string | undefined {
    const nome = nomeDe(el);
    const len = valor.length;
    const pai = (el.parentNode as Element | null)?.localName ?? "";
    if (DOCS.has(nome) || nome === "NIF") return this.mapDoc(valor);
    if (/^\d{50}$/.test(valor)) return this.mapChave(valor);
    if (TEXTO_GENERICO.has(nome)) return preencher("Texto generico ficticio para teste", len);
    if (BASE64.has(nome)) {
      const bytes = Buffer.from(valor.replace(/\s+/g, ""), "base64").length;
      return Buffer.from(Array.from({ length: Math.max(bytes, 1) }, () => Math.floor(this.rnd() * 256))).toString("base64");
    }
    switch (nome) {
      case "xNome":
      case "xFant": {
        const papel = pai === "toma" ? "TOMADOR" : pai === "interm" ? "INTERMEDIARIO" : "PRESTADOR";
        return preencher(`${papel} FICTICIO SERVICOS LTDA`, len);
      }
      case "xLgr":
        return preencher("RUA FICTICIA DE TESTE", len);
      case "xCpl":
        return preencher("SALA FICTICIA", len);
      case "xBairro":
        return preencher("BAIRRO FICTICIO", len);
      case "xCidade":
        return preencher("CIDADE FICTICIA", len);
      case "nro":
        return /^\d+$/.test(valor) ? digitos(len, this.rnd) : String(100 + (len % 900)).slice(0, Math.max(1, len));
      case "CEP":
        return "20" + digitos(6, this.rnd, false);
      case "cEndPost":
        return digitos(len, this.rnd);
      case "fone":
        return "21" + digitos(Math.max(len, 8) - 2, this.rnd, false);
      case "email":
        return `contato${++this.contEmail}@exemplo-ficticio.com.br`;
      case "IM":
      case "nDFSe":
      case "X509SerialNumber":
        return digitos(len, this.rnd);
      case "verAplic":
        return "Anon-1.0";
      default:
        return undefined;
    }
  }

  /** Primeira passada: registra documentos e chaves (inclusive os embutidos em Id). */
  private registrar(doc: Document): void {
    const percorrer = (el: Element): void => {
      const id = el.getAttribute("Id");
      if (id) {
        const m = /^NFS(\d{50})$/.exec(id);
        if (m) this.mapChave(m[1]!);
      }
      const filhos = elementos(el);
      if (filhos.length === 0) {
        const v = el.textContent ?? "";
        if (DOCS.has(nomeDe(el)) && v) this.mapDoc(v);
        if (/^\d{50}$/.test(v)) this.mapChave(v);
      }
      filhos.forEach(percorrer);
    };
    if (doc.documentElement) percorrer(doc.documentElement);
  }

  /** Substituições de subcadeia (chaves e documentos originais embutidos em Id/URI), mais longas primeiro. */
  private substituicoes(): [string, string][] {
    return [...this.chaves, ...this.docs].sort((a, b) => b[0].length - a[0].length);
  }

  private substituir(v: string): string {
    let out = v;
    for (const [de, para] of this.substituicoes()) out = out.split(de).join(para);
    return out;
  }

  anonimizar(xml: string): string {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (!doc.documentElement) throw new Error("XML sem elemento raiz");
    this.registrar(doc);

    const percorrer = (el: Element): void => {
      for (const a of Array.from(el.attributes)) {
        if (atributoEstrutural(a.name)) continue;
        const novo = this.substituir(a.value);
        if (novo !== a.value) el.setAttribute(a.name, novo);
      }
      const filhos = elementos(el);
      if (filhos.length === 0) {
        const v = el.textContent ?? "";
        if (v !== "") {
          const novo = this.textoNovo(el, v) ?? this.substituir(v);
          if (novo !== v) el.textContent = novo;
        }
        return;
      }
      filhos.forEach(percorrer);
    };
    percorrer(doc.documentElement);

    const corpo = new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, "");
    return `<?xml version="1.0" encoding="UTF-8"?>${corpo}`;
  }
}

function elementos(el: Element): Element[] {
  const out: Element[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) out.push(n as Element);
  return out;
}

// ---------------------------------------------------------------- verificação de vazamento

export interface ValorSensivel {
  valor: string;
  /** Nome do elemento ou `elemento@atributo` de onde veio (o que pode ser relatado). */
  origem: string;
}

/** Todo texto/atributo original com 4+ caracteres que não é estrutural (códigos, valores, datas, namespaces...). */
export function valoresSensiveis(xml: string): ValorSensivel[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const out = new Map<string, ValorSensivel>();
  const add = (valor: string, origem: string): void => {
    const v = valor.trim();
    if (v.length < 4 || DECIMAL.test(v) || DATA.test(v) || /^#[A-Z]{3}$/.test(v)) return;
    if (!out.has(v)) out.set(v, { valor: v, origem });
    // Raiz do CNPJ (8 dígitos) também não pode sobrar.
    if (/^\d{14}$/.test(v) && !out.has(v.slice(0, 8))) out.set(v.slice(0, 8), { valor: v.slice(0, 8), origem });
  };
  const percorrer = (el: Element): void => {
    for (const a of Array.from(el.attributes)) {
      if (!atributoEstrutural(a.name)) add(a.value, `${nomeDe(el)}@${a.name}`);
    }
    const filhos = elementos(el);
    if (filhos.length === 0) {
      if (!ESTRUTURAIS.has(nomeDe(el))) add(el.textContent ?? "", nomeDe(el));
      return;
    }
    filhos.forEach(percorrer);
  };
  if (doc.documentElement) percorrer(doc.documentElement);
  return [...out.values()];
}

function ocorre(texto: string, valor: string): boolean {
  if (valor.length >= 8) {
    // Base64 longo (certificado, assinatura) pode ter sido reformatado sem quebras de linha.
    const base64 = valor.length >= 40 && /^[A-Za-z0-9+/=\s]+$/.test(valor);
    return texto.includes(valor) || (base64 && texto.includes(valor.replace(/\s+/g, "")));
  }
  // Valores curtos: só como token inteiro (evita falso positivo dentro de base64 ou de outra sequência de dígitos).
  const esc = valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^0-9A-Za-z])${esc}($|[^0-9A-Za-z])`).test(texto);
}

/** Nomes (únicos, ordenados) dos elementos/atributos cujo valor original aparece em `saida`. Nunca devolve valores. */
export function vazamentos(originais: ValorSensivel[], saida: string): string[] {
  const nomes = new Set<string>();
  for (const { valor, origem } of originais) if (ocorre(saida, valor)) nomes.add(origem);
  return [...nomes].sort();
}

// ---------------------------------------------------------------- plano das fixtures versionadas

export interface ItemPlano {
  /** Nome do arquivo em test/fixtures/anon/. */
  nome: string;
  /** XML original (privado). */
  xml: string;
}

interface NotaPrivada {
  xml: string;
  evento?: string;
}

/**
 * Nomes fixos das fixtures anonimizadas a partir das notas privadas: produção (tpAmb 1) e homologação,
 * cada grupo em ordem de nNFSe; a nota de homologação com evento é `anon-homolog-2-cancelada`.
 */
export function planoFixtures(notas: NotaPrivada[]): ItemPlano[] {
  const nNFSe = (x: string): number => Number(/<nNFSe>(\d+)<\/nNFSe>/.exec(x)?.[1] ?? 0);
  const prod = notas.filter((n) => /<tpAmb>1<\/tpAmb>/.test(n.xml)).sort((a, b) => nNFSe(a.xml) - nNFSe(b.xml));
  const homolog = notas.filter((n) => !prod.includes(n));
  const cancelada = homolog.find((n) => n.evento !== undefined);
  const outras = homolog.filter((n) => n !== cancelada).sort((a, b) => nNFSe(a.xml) - nNFSe(b.xml));
  if (prod.length !== 2 || outras.length !== 1 || !cancelada?.evento) {
    throw new Error(`fixtures privadas inesperadas: ${prod.length} produção, ${homolog.length} homologação`);
  }
  return [
    { nome: "anon-prod-1.xml", xml: prod[0]!.xml },
    { nome: "anon-prod-2.xml", xml: prod[1]!.xml },
    { nome: "anon-homolog-1.xml", xml: outras[0]!.xml },
    { nome: "anon-homolog-2-cancelada.xml", xml: cancelada.xml },
    { nome: "anon-evento-cancelamento.xml", xml: cancelada.evento },
  ];
}

function nomeDe(el: Element): string {
  return el.localName ?? el.nodeName;
}
