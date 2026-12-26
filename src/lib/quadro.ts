import "server-only";

import { createWriteStream } from "node:fs";
import { chmod, mkdir, open, rm } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import { assinar, iguais } from "@/lib/cripto";
import { db } from "@/lib/db";

/**
 * Imagens do Quadro de visão (só da dona). Ficam em dados/quadro (volume
 * persistente, fora de qualquer pasta pública). Toda imagem é reaberta e
 * gravada de novo em WEBP: isso tira EXIF, local e dados da câmera. A leitura
 * é por endereço assinado que vale 10 minutos, gerado só na sessão da dona.
 */
export const PASTA_QUADRO = path.resolve(process.cwd(), "dados", "quadro");
export const LIMITE_QUADRO = 10 * 1024 * 1024;
const VALIDADE_S = 10 * 60;

export class ErroQuadro extends Error {}

const TIPOS = [
  { nome: "JPG", bate: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { nome: "PNG", bate: (b: Buffer) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" },
  { nome: "WEBP", bate: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  { nome: "HEIC", bate: (b: Buffer) => b.subarray(4, 8).toString("latin1") === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1|avif)$/.test(b.subarray(8, 12).toString("latin1")) },
];

const arquivoDe = (nome: string, mini: boolean) => {
  if (!/^[a-z0-9]{10,40}$/i.test(nome)) throw new ErroQuadro("Arquivo inválido.");
  return path.join(PASTA_QUADRO, `${nome}${mini ? ".mini" : ""}.webp`);
};

/** Recebe o corpo do envio (até 10 MB), confere os primeiros bytes e grava sem metadados. */
export async function guardarImagemQuadro(corpo: ReadableStream<Uint8Array> | null) {
  if (!corpo) throw new ErroQuadro("Mande a imagem no corpo do pedido.");
  await mkdir(PASTA_QUADRO, { recursive: true, mode: 0o700 });
  const nome = crypto.randomUUID().replace(/-/g, "");
  const temp = path.join(PASTA_QUADRO, `envio-${nome}.parte`);
  try {
    let total = 0;
    const contar = new Transform({
      transform(pedaco: Buffer, _enc, pronto) {
        total += pedaco.length;
        if (total > LIMITE_QUADRO) pronto(new ErroQuadro("Imagem grande demais (máximo 10 MB)."));
        else pronto(null, pedaco);
      },
    });
    await pipeline(Readable.fromWeb(corpo as never), contar, createWriteStream(temp, { mode: 0o600 }));
    if (!total) throw new ErroQuadro("A imagem veio vazia.");
    const fd = await open(temp, "r");
    const cabeca = Buffer.alloc(16);
    await fd.read(cabeca, 0, 16, 0);
    await fd.close();
    const t = TIPOS.find((x) => x.bate(cabeca));
    if (!t) throw new ErroQuadro("Formato não aceito. Use JPG, PNG ou WEBP.");
    const sharp = (await import("sharp")).default;
    let info: { width: number; height: number };
    try {
      // .rotate() aplica a orientação; sem withMetadata(), o EXIF (local, câmera) não vai junto.
      info = await sharp(temp, { limitInputPixels: 80_000_000 }).rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toFile(arquivoDe(nome, false));
      await sharp(arquivoDe(nome, false)).resize(720, 720, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toFile(arquivoDe(nome, true));
      // Só o próprio servidor lê os arquivos.
      await chmod(arquivoDe(nome, false), 0o600);
      await chmod(arquivoDe(nome, true), 0o600);
    } catch {
      await apagarImagemQuadro(nome);
      throw new ErroQuadro(t.nome === "HEIC" ? "Esta foto HEIC não abriu aqui. No iPhone, escolha pela galeria (ele converte para JPG) ou exporte como JPG." : "Não consegui abrir essa imagem.");
    }
    return { nome, largura: info.width, altura: info.height };
  } finally {
    await rm(temp, { force: true });
  }
}

export async function apagarImagemQuadro(nome: string | null | undefined) {
  if (!nome) return;
  try {
    await rm(arquivoDe(nome, false), { force: true });
    await rm(arquivoDe(nome, true), { force: true });
  } catch {
    /* nome inválido: nada a apagar */
  }
}

/** Endereço assinado da imagem (10 min). */
export async function urlImagemQuadro(id: string, mini: boolean) {
  const v = mini ? "mini" : "inteira";
  const e = Math.floor(Date.now() / 1000) + VALIDADE_S;
  const s = await assinar(`quadro:${id}:${v}:${e}`);
  return `/quadro/img/${id}?v=${v}&e=${e}&s=${encodeURIComponent(s)}`;
}

export async function assinaturaValida(id: string, v: string, e: string, s: string) {
  if (v !== "mini" && v !== "inteira") return false;
  const exp = Number(e);
  if (!Number.isFinite(exp) || exp < Date.now() / 1000 || exp > Date.now() / 1000 + VALIDADE_S + 60) return false;
  return iguais(s, await assinar(`quadro:${id}:${v}:${e}`));
}

export async function caminhoImagem(id: string, mini: boolean) {
  const item = await db.quadroItem.findUnique({ where: { id }, select: { arquivo: true } });
  if (!item?.arquivo) return null;
  return arquivoDe(item.arquivo, mini);
}

export async function carregarQuadro() {
  const itens = await db.quadroItem.findMany({ orderBy: [{ z: "asc" }, { criadoEm: "asc" }] });
  return Promise.all(
    itens.map(async (i) => ({
      id: i.id,
      tipo: i.tipo as "imagem" | "frase",
      texto: i.texto,
      legenda: i.legenda,
      tom: i.tom,
      x: i.x,
      y: i.y,
      largura: i.largura,
      rotacao: i.rotacao,
      z: i.z,
      proporcao: i.largura0 && i.altura0 ? i.altura0 / i.largura0 : 0.75,
      mini: i.arquivo ? await urlImagemQuadro(i.id, true) : null,
      inteira: i.arquivo ? await urlImagemQuadro(i.id, false) : null,
    })),
  );
}
export type ItemQuadro = Awaited<ReturnType<typeof carregarQuadro>>[number];
