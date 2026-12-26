import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { barrarQuadro } from "@/app/quadro/acesso";
import { assinaturaValida, caminhoImagem } from "@/lib/quadro";

export const dynamic = "force-dynamic";

/** Imagem do Quadro: sessão da dona + endereço assinado de 10 minutos. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const barrado = await barrarQuadro(req);
  if (barrado) return barrado;
  const { id } = await params;
  const u = new URL(req.url).searchParams;
  const v = u.get("v") ?? "";
  if (!(await assinaturaValida(id, v, u.get("e") ?? "", u.get("s") ?? ""))) return new Response("Endereço vencido. Recarregue a página.", { status: 403 });
  const arquivo = await caminhoImagem(id, v === "mini").catch(() => null);
  const s = arquivo ? await stat(arquivo).catch(() => null) : null;
  if (!arquivo || !s) return new Response("Imagem não encontrada.", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(arquivo)) as ReadableStream, {
    headers: {
      "content-type": "image/webp",
      "content-length": String(s.size),
      "cache-control": "private, max-age=600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'",
      "referrer-policy": "no-referrer",
    },
  });
}
