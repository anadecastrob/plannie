import "server-only";

import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { db } from "@/lib/db";

/**
 * Arquivos dos posts (dados/midias). O envio é em fluxo direto para o disco,
 * então vídeo grande não ocupa memória. Só imagem, vídeo e PDF, conferidos
 * pelos primeiros bytes (a extensão do nome não vale).
 */
export const PASTA_MIDIAS = path.resolve(process.cwd(), "dados", "midias");
export const LIMITE_ARQUIVO = 200 * 1024 * 1024;
const LIMITE_TOTAL = 6 * 1024 * 1024 * 1024;

export class ErroMidia extends Error {}

const TIPOS: { tipo: string; extensao: string; bate: (b: Buffer) => boolean }[] = [
  { tipo: "image/jpeg", extensao: "jpg", bate: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { tipo: "image/png", extensao: "png", bate: (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" },
  { tipo: "image/gif", extensao: "gif", bate: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  { tipo: "image/webp", extensao: "webp", bate: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  { tipo: "application/pdf", extensao: "pdf", bate: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { tipo: "video/webm", extensao: "webm", bate: (b) => b.subarray(0, 4).toString("hex") === "1a45dfa3" },
  { tipo: "video/quicktime", extensao: "mov", bate: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" && b.subarray(8, 10).toString("latin1") === "qt" },
  { tipo: "video/mp4", extensao: "mp4", bate: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" },
];

const caminho = (m: { id: string; extensao: string }) => path.join(PASTA_MIDIAS, `${m.id}.${m.extensao}`);
const caminhoMini = (id: string) => path.join(PASTA_MIDIAS, `${id}.mini.webp`);

export async function guardarMidia(postId: string, corpo: ReadableStream<Uint8Array> | null, o: { nome: string; ordem?: number; capa?: boolean; alt?: string | null }) {
  if (!corpo) throw new ErroMidia("Mande o arquivo no corpo do pedido.");
  const usado = await db.midia.aggregate({ _sum: { tamanho: true } });
  if ((usado._sum.tamanho ?? 0) > LIMITE_TOTAL) throw new ErroMidia("O espaço das mídias encheu (6 GB). Apague posts antigos.");
  await mkdir(PASTA_MIDIAS, { recursive: true });
  const temp = path.join(PASTA_MIDIAS, `envio-${crypto.randomUUID()}.parte`);
  try {
    let total = 0;
    const contar = new Transform({
      transform(pedaco: Buffer, _enc, pronto) {
        total += pedaco.length;
        if (total > LIMITE_ARQUIVO) pronto(new ErroMidia("Arquivo grande demais (máximo 200 MB)."));
        else pronto(null, pedaco);
      },
    });
    await pipeline(Readable.fromWeb(corpo as never), contar, createWriteStream(temp));
    if (!total) throw new ErroMidia("O arquivo veio vazio.");
    const fd = await open(temp, "r");
    const cabeca = Buffer.alloc(16);
    await fd.read(cabeca, 0, 16, 0);
    await fd.close();
    const t = TIPOS.find((x) => x.bate(cabeca));
    if (!t) throw new ErroMidia("Formato não aceito. Use JPG, PNG, WEBP, GIF, MP4, MOV, WEBM ou PDF.");
    const ordem = o.ordem ?? ((await db.midia.aggregate({ where: { postId }, _max: { ordem: true } }))._max.ordem ?? -1) + 1;
    const m = await db.midia.create({ data: { postId, nome: o.nome.slice(0, 160) || `arquivo.${t.extensao}`, tipo: t.tipo, extensao: t.extensao, tamanho: total, ordem, capa: !!o.capa && t.tipo.startsWith("image/"), alt: o.alt?.slice(0, 1000) || null } });
    const { rename } = await import("node:fs/promises");
    try {
      await rename(temp, caminho(m));
    } catch (e) {
      await db.midia.delete({ where: { id: m.id } });
      throw e;
    }
    if (t.tipo.startsWith("image/")) {
      try {
        const sharp = (await import("sharp")).default;
        await sharp(caminho(m), { limitInputPixels: 60_000_000 }).rotate().resize(520, 650, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toFile(caminhoMini(m.id));
        return await db.midia.update({ where: { id: m.id }, data: { miniatura: true } });
      } catch {
        /* sem miniatura: a tela usa o arquivo inteiro */
      }
    }
    return m;
  } finally {
    await rm(temp, { force: true });
  }
}

export async function apagarArquivos(midias: { id: string; extensao: string }[]) {
  for (const m of midias) {
    await rm(caminho(m), { force: true });
    await rm(caminhoMini(m.id), { force: true });
  }
}

/** Entrega o arquivo (com Range, que o vídeo no Safari e no iPhone exige). */
export async function entregarMidia(req: Request, id: string): Promise<Response> {
  const m = await db.midia.findUnique({ where: { id } });
  if (!m) return new Response("Arquivo não encontrado.", { status: 404 });
  const u = new URL(req.url).searchParams;
  const mini = u.get("mini") === "1" && m.miniatura;
  const arquivo = mini ? caminhoMini(m.id) : caminho(m);
  const s = await stat(arquivo).catch(() => null);
  if (!s) return new Response("Arquivo não encontrado.", { status: 404 });
  const seguro = m.nome.replace(/[^\w.\- ]+/g, "_");
  const cab: Record<string, string> = {
    "content-type": mini ? "image/webp" : m.tipo,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=86400",
    "x-content-type-options": "nosniff",
    "content-security-policy": "sandbox; default-src 'none'",
    "content-disposition": `${u.get("baixar") === "1" ? "attachment" : "inline"}; filename="${seguro}"`,
  };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (r && (r[1] || r[2])) {
    const ini = r[1] ? Number(r[1]) : Math.max(0, s.size - Number(r[2]));
    const fim = r[1] && r[2] ? Math.min(Number(r[2]), s.size - 1) : s.size - 1;
    if (ini > fim || ini >= s.size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${s.size}` } });
    return new Response(Readable.toWeb(createReadStream(arquivo, { start: ini, end: fim })) as ReadableStream, { status: 206, headers: { ...cab, "content-range": `bytes ${ini}-${fim}/${s.size}`, "content-length": String(fim - ini + 1) } });
  }
  return new Response(Readable.toWeb(createReadStream(arquivo)) as ReadableStream, { headers: { ...cab, "content-length": String(s.size) } });
}
