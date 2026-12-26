import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { arquivoDaCopia } from "@/lib/copias";
import { ehDona } from "@/lib/dona";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/**
 * Baixa uma cópia do banco. Só a dona: a cópia tem tudo (Saúde, Diário, Quadro,
 * hashes de senha e das chaves). Outras contas recebem 404, como se não existisse.
 */
export async function GET(req: Request, { params }: { params: Promise<{ nome: string }> }) {
  if (req.headers.get("authorization") || req.headers.get("x-api-key")) return new Response("Não disponível pela API.", { status: 403 });
  if (!(await usuarioAtual())) return new Response("Entre no painel.", { status: 401 });
  if (!(await ehDona())) return new Response("Cópia não encontrada.", { status: 404 });
  const { nome } = await params;
  const arquivo = arquivoDaCopia(nome);
  const s = arquivo ? await stat(arquivo).catch(() => null) : null;
  if (!arquivo || !s) return new Response("Cópia não encontrada.", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(arquivo)) as ReadableStream, {
    headers: { "content-type": "application/vnd.sqlite3", "content-length": String(s.size), "content-disposition": `attachment; filename="${nome}"`, "cache-control": "no-store" },
  });
}
