import { X509Certificate } from "node:crypto";
import { XMLSerializer } from "@xmldom/xmldom";
import { C14nCanonicalization, ExclusiveCanonicalization, findAncestorNs, SignedXml } from "xml-crypto";
import { DanfyError } from "../errors.js";
import { cnpjsDoCertificado } from "./icp-san.js";
import type { TrustStore } from "./trust-store.js";

export type MotivoAssinatura =
  | "AUSENTE"
  | "REFERENCIA"
  | "DIGEST"
  | "ASSINATURA"
  | "CADEIA"
  | "VALIDADE"
  | "SIGNATARIO";

/** Quem pode assinar: o CNPJ do titular do certificado final (SAN ICP-Brasil 2.16.76.1.3.3). */
export interface SignerPolicy {
  nome: string;
  cnpjs: readonly string[];
}

/**
 * Signatário do Sistema Nacional NFS-e. CNPJ extraído em 2026-11-07 do SubjectAltName
 * (otherName 2.16.76.1.3.3) dos certificados finais das 4 NFS-e reais de `fixtures-private/`
 * (2 de produção, tpAmb=1, e 2 de homologação, tpAmb=2): o mesmo CNPJ nos dois ambientes
 * (SERPRO, que também consta no OU do subject). Emissor: AC SERPRO Final SSL.
 */
export const SIGNATARIO_SISTEMA_NACIONAL_NFSE: SignerPolicy = Object.freeze({
  nome: "Sistema Nacional NFS-e",
  cnpjs: Object.freeze(["33683111000107"]),
});

const CNPJ_RE = /^\d{14}$/;

const DSIG = "http://www.w3.org/2000/09/xmldsig#";

const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const EXC_C14N = "http://www.w3.org/2001/10/xml-exc-c14n#";
const EXC_C14N_WC = "http://www.w3.org/2001/10/xml-exc-c14n#WithComments";
const ENVELOPED = "http://www.w3.org/2000/09/xmldsig#enveloped-signature";
const RSA_SHA1 = "http://www.w3.org/2000/09/xmldsig#rsa-sha1";
const RSA_SHA256 = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256";
const SHA1 = "http://www.w3.org/2000/09/xmldsig#sha1";
const SHA256 = "http://www.w3.org/2001/04/xmlenc#sha256";

/** Únicos algoritmos aceitos (lista fechada; qualquer outro → ASSINATURA). */
const CANONICALIZACOES = new Set([C14N, EXC_C14N, EXC_C14N_WC]);
const ASSINATURAS = new Set([RSA_SHA1, RSA_SHA256]);
const DIGESTS = new Set([SHA1, SHA256]);
const C14N_TRANSFORMS = new Set([C14N, EXC_C14N, EXC_C14N_WC]);

/** Atributos que o xml-crypto trata como identificador (comparação por nome local, qualquer namespace). */
const ID_ATTRS = new Set(["Id", "ID", "id"]);
const ID_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const MAX_CERTS_KEYINFO = 4;
const MAX_PROFUNDIDADE_CADEIA = 8;

const ALGORITMO_SEGURO_RE = /^https?:\/\/[A-Za-z0-9./#_-]{1,100}$/;

/**
 * Nunca anexa `cause`: mensagens do xml-crypto podem conter trechos da assinatura/XML.
 * `algoritmo` só entra se tiver formato de URI de algoritmo (nada mais do XML vaza).
 */
function falha(motivo: MotivoAssinatura, extra?: { algoritmo?: string }): never {
  const detalhes: Record<string, unknown> = { motivo };
  if (extra?.algoritmo !== undefined && ALGORITMO_SEGURO_RE.test(extra.algoritmo)) detalhes.algoritmo = extra.algoritmo;
  throw new DanfyError("ASSINATURA_INVALIDA", detalhes);
}

function filhosElemento(n: Node): Element[] {
  const out: Element[] = [];
  for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) out.push(c as Element);
  return out;
}

function ehDsig(e: Element | undefined, nome: string): e is Element {
  return e !== undefined && e.namespaceURI === DSIG && e.localName === nome;
}

/** Só espaço em branco permitido entre elementos de estrutura da assinatura. */
function semConteudoExtra(e: Element): boolean {
  for (let c = e.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1) continue;
    if (c.nodeType === 3 && /^\s*$/.test(c.nodeValue ?? "")) continue;
    return false;
  }
  return true;
}

/** Conta, no documento inteiro, os atributos Id/ID/id (qualquer namespace) com o valor dado. */
function contarId(doc: Document, valor: string): number {
  let n = 0;
  const pilha: Node[] = [doc.documentElement];
  while (pilha.length) {
    const e = pilha.pop() as Element;
    const attrs = e.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const a = attrs.item(i);
      if (a && ID_ATTRS.has(a.localName ?? a.name) && a.value === valor) n++;
    }
    for (const c of filhosElemento(e)) pilha.push(c);
  }
  return n;
}

function contemComentario(n: Node): boolean {
  for (let c = n.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 8) return true;
    if (c.nodeType === 1 && contemComentario(c)) return true;
  }
  return false;
}

function algoritmo(e: Element): string {
  return e.getAttribute("Algorithm") ?? "";
}

interface Estrutura {
  canonicalizacao: string;
  transforms: string[];
  certs: X509Certificate[];
}

/** Validação estrita e fechada da estrutura da `<Signature>` antes de qualquer criptografia. */
function lerEstrutura(sig: Element, id: string): Estrutura {
  const filhos = filhosElemento(sig);
  const [signedInfo, signatureValue, keyInfo, ...resto] = filhos;
  if (!semConteudoExtra(sig) || !ehDsig(signedInfo, "SignedInfo") || !ehDsig(signatureValue, "SignatureValue")) {
    falha("ASSINATURA");
  }
  if (resto.length > 0 || (keyInfo !== undefined && !ehDsig(keyInfo, "KeyInfo"))) falha("ASSINATURA");

  if (!semConteudoExtra(signedInfo)) falha("ASSINATURA");
  const [cm, sm, ...refs] = filhosElemento(signedInfo);
  if (!ehDsig(cm, "CanonicalizationMethod") || !ehDsig(sm, "SignatureMethod")) falha("ASSINATURA");
  if (!CANONICALIZACOES.has(algoritmo(cm)) || filhosElemento(cm).length > 0 || !semConteudoExtra(cm)) {
    falha("ASSINATURA", { algoritmo: algoritmo(cm) });
  }
  if (!ASSINATURAS.has(algoritmo(sm)) || filhosElemento(sm).length > 0 || !semConteudoExtra(sm)) {
    falha("ASSINATURA", { algoritmo: algoritmo(sm) });
  }
  if (refs.length !== 1 || !ehDsig(refs[0], "Reference")) falha("REFERENCIA");
  const ref = refs[0];
  if (ref.getAttribute("URI") !== `#${id}`) falha("REFERENCIA");
  if (!semConteudoExtra(ref)) falha("ASSINATURA");

  let partes = filhosElemento(ref);
  const transforms: string[] = [];
  if (ehDsig(partes[0], "Transforms")) {
    const ts = partes[0];
    if (!semConteudoExtra(ts)) falha("ASSINATURA");
    for (const t of filhosElemento(ts)) {
      if (!ehDsig(t, "Transform") || filhosElemento(t).length > 0 || !semConteudoExtra(t)) falha("ASSINATURA");
      transforms.push(algoritmo(t));
    }
    partes = partes.slice(1);
  }
  // Sequências aceitas: [enveloped]? [c14n | exc-c14n | exc-c14n#WithComments]?
  let i = 0;
  if (transforms[i] === ENVELOPED) i++;
  if (i < transforms.length && C14N_TRANSFORMS.has(transforms[i]!)) i++;
  if (i !== transforms.length) falha("ASSINATURA", { algoritmo: (transforms[i] ?? "") });

  const [dm, dv, ...outros] = partes;
  if (!ehDsig(dm, "DigestMethod") || !ehDsig(dv, "DigestValue") || outros.length > 0) falha("ASSINATURA");
  if (!DIGESTS.has(algoritmo(dm))) falha("ASSINATURA", { algoritmo: algoritmo(dm) });

  // KeyInfo: só certificados em X509Data/X509Certificate. Nenhum outro dado do KeyInfo é usado.
  const certs: X509Certificate[] = [];
  if (keyInfo) {
    for (const xd of filhosElemento(keyInfo)) {
      if (!ehDsig(xd, "X509Data")) continue;
      for (const c of filhosElemento(xd)) {
        if (!ehDsig(c, "X509Certificate")) continue;
        if (certs.length >= MAX_CERTS_KEYINFO) falha("ASSINATURA");
        const b64 = (c.textContent ?? "").replace(/\s+/g, "");
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) falha("ASSINATURA");
        try {
          certs.push(new X509Certificate(Buffer.from(b64, "base64")));
        } catch {
          falha("ASSINATURA");
        }
      }
    }
  }
  if (certs.length === 0) falha("ASSINATURA");

  return { canonicalizacao: algoritmo(cm), transforms, certs };
}

function novoVerificador(cert: X509Certificate): SignedXml {
  const sx = new SignedXml({ publicCert: cert.toString() });
  // Defesa em profundidade: o xml-crypto só conhece os algoritmos da lista fechada.
  const sxa = sx as unknown as {
    CanonicalizationAlgorithms: Record<string, unknown>;
    HashAlgorithms: Record<string, unknown>;
    SignatureAlgorithms: Record<string, unknown>;
  };
  const filtrar = (m: Record<string, unknown>, ok: Set<string>) =>
    Object.fromEntries(Object.entries(m).filter(([k]) => ok.has(k)));
  sxa.CanonicalizationAlgorithms = filtrar(sxa.CanonicalizationAlgorithms, new Set([...CANONICALIZACOES, ENVELOPED]));
  sxa.HashAlgorithms = filtrar(sxa.HashAlgorithms, DIGESTS);
  sxa.SignatureAlgorithms = filtrar(sxa.SignatureAlgorithms, ASSINATURAS);
  return sx;
}

/**
 * Forma canônica do próprio `target` (no DOM do chamador) segundo as transformações aceitas.
 * Como a `Signature` é irmã (não descendente) do alvo, a transformação enveloped não remove nada.
 * Referências "#id" são desreferenciadas sem comentários, e comentários no alvo já foram recusados.
 */
function canonicoDoAlvo(doc: Document, target: Element, id: string, transforms: string[]): string {
  const ultima = transforms[transforms.length - 1];
  const opts = {
    defaultNsForPrefix: { ds: DSIG },
    ancestorNamespaces: findAncestorNs(doc as never, `//*[@Id='${id}']`) as never,
    inclusiveNamespacesPrefixList: [] as string[],
  };
  const node = target.cloneNode(true);
  if (ultima === EXC_C14N || ultima === EXC_C14N_WC) {
    return new ExclusiveCanonicalization().process(node as never, { ...opts, ancestorNamespaces: [] }).toString();
  }
  return new C14nCanonicalization().process(node as never, opts as never).toString();
}

function valido(c: X509Certificate, at: number): boolean {
  const de = Date.parse(c.validFrom);
  const ate = Date.parse(c.validTo);
  return Number.isFinite(de) && Number.isFinite(ate) && de <= at && at <= ate;
}

function emite(filho: X509Certificate, emissor: X509Certificate): boolean {
  try {
    return emissor.ca && filho.checkIssued(emissor) && filho.verify(emissor.publicKey);
  } catch {
    return false;
  }
}

/**
 * Monta o caminho leaf → intermediárias do store → raiz do store. Os certificados do KeyInfo,
 * exceto o que verificou a assinatura, nunca entram no caminho. Revogação não é verificada.
 */
function verificarCadeia(leaf: X509Certificate, store: TrustStore, at: Date): void {
  const t = at.getTime();
  const ehRaiz = (c: X509Certificate) => store.roots.some((r) => r.raw.equals(c.raw));
  const candidatos = [...store.roots, ...store.intermediates];
  let algumCaminho = false;

  const buscar = (c: X509Certificate, visitados: Set<string>): boolean => {
    const ok = Number.isFinite(t) && valido(c, t);
    if (ehRaiz(c)) {
      algumCaminho = true;
      return ok;
    }
    if (visitados.size >= MAX_PROFUNDIDADE_CADEIA) return false;
    for (const e of candidatos) {
      if (visitados.has(e.fingerprint256) || !emite(c, e)) continue;
      const prox = new Set(visitados).add(e.fingerprint256);
      if (buscar(e, prox) && ok) return true;
    }
    return false;
  };

  if (buscar(leaf, new Set([leaf.fingerprint256]))) return;
  falha(algumCaminho ? "VALIDADE" : "CADEIA");
}

/**
 * Verifica a assinatura XMLDSig que é irmã de `target` e cobre exatamente `target` (anti-wrapping),
 * e a cadeia do certificado signatário até uma raiz do `store`, com validade em `opts.at`.
 * Lança `ASSINATURA_INVALIDA` com `detalhes.motivo`.
 */
export function verifySignature(
  doc: Document,
  target: Element,
  store: TrustStore,
  opts: { at: Date; signer: SignerPolicy },
): void {
  // 1. Identidade do alvo: Id bem formado e único no documento inteiro.
  if (target.ownerDocument !== doc || target.nodeType !== 1) falha("REFERENCIA");
  const id = target.getAttribute("Id") ?? "";
  if (!ID_RE.test(id) || contarId(doc, id) !== 1) falha("REFERENCIA");

  // 2. A Signature tem que ser irmã do alvo, e só pode haver uma.
  const pai = target.parentNode;
  const sigs = pai ? filhosElemento(pai).filter((e) => ehDsig(e, "Signature")) : [];
  if (sigs.length === 0) falha("AUSENTE");
  if (sigs.length > 1) falha("REFERENCIA");
  const sig = sigs[0]!;

  // 3. Comentários no conteúdo assinado são descartados pela canonicalização: recusar.
  if (contemComentario(target)) falha("REFERENCIA");

  // 4. Estrutura e algoritmos (lista fechada); Reference URI = "#" + Id.
  const est = lerEstrutura(sig, id);

  // 5. Verificação criptográfica. O xml-crypto relê o documento serializado; a ligação com o
  //    `target` do chamador é provada no passo 6.
  const xml = new XMLSerializer().serializeToString(doc as never);
  const sigXml = new XMLSerializer().serializeToString(sig as never);
  let verificado: { sx: SignedXml; cert: X509Certificate } | undefined;
  for (const cert of est.certs) {
    const sx = novoVerificador(cert);
    let ok: boolean;
    try {
      sx.loadSignature(sigXml);
      ok = sx.checkSignature(xml);
    } catch (cause: unknown) {
      const msg = cause instanceof Error ? cause.message : "";
      if (msg.startsWith("invalid signature: the signature value")) continue; // chave errada → próximo
      if (/multiple elements|multiple Signature/.test(msg)) falha("REFERENCIA");
      falha("ASSINATURA");
    }
    if (!ok) {
      const erro = sx.getReferences()[0]?.validationError?.message ?? "";
      falha(/could not find such element/.test(erro) ? "REFERENCIA" : "DIGEST");
    }
    verificado = { sx, cert };
    break;
  }
  if (!verificado) falha("ASSINATURA");

  // 6. Anti-wrapping: o que foi digerido e assinado tem que ser exatamente a forma canônica do
  //    `target` recebido (independe de como o xml-crypto reparseou o documento).
  const assinados = verificado.sx.getSignedReferences();
  let canonico: string;
  try {
    canonico = canonicoDoAlvo(doc, target, id, est.transforms);
  } catch {
    falha("REFERENCIA");
  }
  if (assinados.length !== 1 || assinados[0] !== canonico) falha("REFERENCIA");

  // 7–8. Cadeia, validade e titular do certificado que verificou a assinatura.
  verificarCertificadoSignatario(verificado.cert, store, opts);
}

/**
 * Uso interno (exportado para testes): passos 7 e 8 de `verifySignature` sobre um certificado já usado para
 * verificar a assinatura — cadeia até uma raiz do `store` com validade de todo o caminho em `opts.at`
 * (CADEIA/VALIDADE) e CNPJ do titular na política (SIGNATARIO). Não substitui `verifySignature`.
 */
export function verificarCertificadoSignatario(
  cert: X509Certificate,
  store: TrustStore,
  opts: { at: Date; signer: SignerPolicy },
): void {
  // 7. Cadeia ICP-Brasil (ou do store dado) e validade em opts.at.
  verificarCadeia(cert, store, opts.at);
  // 8. Titular do certificado: CNPJ (SAN otherName 2.16.76.1.3.3) tem que estar na política.
  verificarSignatario(cert, opts.signer);
}

function verificarSignatario(cert: X509Certificate, politica: SignerPolicy): void {
  if (!politica || !Array.isArray(politica.cnpjs) || politica.cnpjs.length === 0) falha("SIGNATARIO");
  let cnpjs: string[];
  try {
    cnpjs = cnpjsDoCertificado(cert);
  } catch {
    falha("SIGNATARIO");
  }
  // Exatamente um CNPJ, com 14 dígitos, e presente na lista da política.
  if (cnpjs.length !== 1 || !CNPJ_RE.test(cnpjs[0]!) || !politica.cnpjs.includes(cnpjs[0]!)) falha("SIGNATARIO");
}
