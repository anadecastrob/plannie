import { revalidatePath } from "next/cache";

import { barrarQuadro } from "@/app/quadro/acesso";
import { db } from "@/lib/db";
import { apagarImagemQuadro, ErroQuadro, guardarImagemQuadro, urlImagemQuadro } from "@/lib/quadro";

export const dynamic = "force-dynamic";

const num = (v: string | null, min: number, max: number, padrao: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : padrao;
};

/** Envio de uma imagem para o Quadro (corpo = o arquivo). Cai no centro visível. */
export async function POST(req: Request) {
  const barrado = await barrarQuadro(req, true);
  if (barrado) return barrado;
  if (Number(req.headers.get("content-length") ?? 0) > 10 * 1024 * 1024 + 1024) return Response.json({ erro: "Imagem grande demais (máximo 10 MB)." }, { status: 413 });
  const u = new URL(req.url).searchParams;
  let nome: string | null = null;
  try {
    const img = await guardarImagemQuadro(req.body);
    nome = img.nome;
    const largura = 22;
    const proporcao = img.altura / Math.max(1, img.largura);
    const x = num(u.get("x"), 0, 100 - largura, 39) ;
    const y = num(u.get("y"), 0, 90, 30);
    const z = ((await db.quadroItem.aggregate({ _max: { z: true } }))._max.z ?? 0) + 1;
    const rotacao = Math.round((Math.random() * 8 - 4) * 10) / 10;
    const item = await db.quadroItem.create({ data: { tipo: "imagem", arquivo: img.nome, largura0: img.largura, altura0: img.altura, x, y, largura, rotacao, z } });
    revalidatePath("/quadro");
    return Response.json({
      item: { id: item.id, tipo: "imagem", texto: null, legenda: null, tom: null, x, y, largura, rotacao, z, proporcao, mini: await urlImagemQuadro(item.id, true), inteira: await urlImagemQuadro(item.id, false) },
    });
  } catch (e) {
    if (nome) await apagarImagemQuadro(nome);
    if (e instanceof ErroQuadro) return Response.json({ erro: e.message }, { status: 400 });
    console.error("[quadro]", e);
    return Response.json({ erro: "Não consegui guardar a imagem." }, { status: 500 });
  }
}
