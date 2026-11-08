import { periodoBrasilia } from "../quota/tempo";

export interface PdfStorage {
  put(path: string, bytes: Uint8Array): Promise<void>;
  urlAssinada(path: string, segundos: number): Promise<string>;
  remover(paths: string[]): Promise<void>;
  removerPrefixo(prefixo: string): Promise<void>;
}

/** `{org_id}/{AAAA}/{MM}/{render_id}.pdf`, com ano e mês de Brasília. */
export function caminhoPdf(orgId: string, renderId: string, agora: Date): string {
  const [ano, mes] = periodoBrasilia(agora).split("-");
  return `${orgId}/${ano}/${mes}/${renderId}.pdf`;
}

const BUCKET = "pdfs";

/** Subconjunto estrutural do cliente do Supabase Storage usado aqui. */
export interface ClienteStorage {
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Uint8Array,
        opts?: { contentType?: string; upsert?: boolean },
      ): Promise<{ error: { message: string } | null }>;
      createSignedUrl(
        path: string,
        segundos: number,
      ): Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }>;
      remove(paths: string[]): Promise<{ error: { message: string } | null }>;
      list(
        prefixo: string,
        opts?: { limit?: number; offset?: number },
      ): Promise<{ data: { name: string; id?: string | null }[] | null; error: { message: string } | null }>;
    };
  };
}

export function criarStorageSupabase(client: ClienteStorage, tamanhoPagina = 1000): PdfStorage {
  const bucket = () => client.storage.from(BUCKET);
  // Mensagens do provedor não são repassadas (podem conter caminhos).
  const falha = (op: string) => new Error(`storage:${op}`);

  /** A listagem é por pasta: pagina cada uma até uma página curta e desce nas subpastas (sem `id`). */
  async function listarRecursivo(prefixo: string): Promise<string[]> {
    const saida: string[] = [];
    for (let offset = 0; ; offset += tamanhoPagina) {
      const { data, error } = await bucket().list(prefixo, { limit: tamanhoPagina, offset });
      if (error) throw falha("list");
      const itens = data ?? [];
      for (const item of itens) {
        const caminho = `${prefixo}/${item.name}`;
        if (item.id) saida.push(caminho);
        else saida.push(...(await listarRecursivo(caminho)));
      }
      if (itens.length < tamanhoPagina) return saida;
    }
  }

  return {
    async put(path, bytes) {
      const { error } = await bucket().upload(path, bytes, { contentType: "application/pdf", upsert: true });
      if (error) throw falha("put");
    },
    async urlAssinada(path, segundos) {
      const { data, error } = await bucket().createSignedUrl(path, segundos);
      if (error || !data) throw falha("url");
      return data.signedUrl;
    },
    async remover(paths) {
      if (paths.length === 0) return;
      const { error } = await bucket().remove(paths);
      if (error) throw falha("remove");
    },
    async removerPrefixo(prefixo) {
      const limpo = prefixo.replace(/\/+$/, "");
      const todos = await listarRecursivo(limpo);
      for (let i = 0; i < todos.length; i += 100) {
        const { error } = await bucket().remove(todos.slice(i, i + 100));
        if (error) throw falha("remove");
      }
    },
  };
}

export interface StorageMemoria extends PdfStorage {
  objetos: Map<string, Uint8Array>;
}

export function criarStorageMemoria(): StorageMemoria {
  const objetos = new Map<string, Uint8Array>();
  return {
    objetos,
    async put(path, bytes) {
      objetos.set(path, bytes);
    },
    async urlAssinada(path, segundos) {
      if (!objetos.has(path)) throw new Error("storage:url");
      return `memoria://${path}?expira=${segundos}`;
    },
    async remover(paths) {
      for (const p of paths) objetos.delete(p);
    },
    async removerPrefixo(prefixo) {
      const base = prefixo.endsWith("/") ? prefixo : `${prefixo}/`;
      for (const k of [...objetos.keys()]) if (k.startsWith(base)) objetos.delete(k);
    },
  };
}
