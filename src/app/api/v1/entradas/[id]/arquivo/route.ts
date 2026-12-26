import { ErroApi, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Baixa a foto ou o anexo de um item da Entrada. */
export const GET = rota<{ id: string }>(async (_req, _q, { id }) => {
  const e = await db.entrada.findUnique({ where: { id }, select: { arquivoDados: true, arquivoTipo: true, arquivoNome: true } });
  if (!e?.arquivoDados) throw new ErroApi(404, "nao_encontrado", "Esse item não tem arquivo.");
  const nome = encodeURIComponent(e.arquivoNome ?? "arquivo");
  const tipo = e.arquivoTipo ?? "application/octet-stream";
  // Texto vira download para não ser lido como página.
  const inline = tipo.startsWith("image/") || tipo === "application/pdf";
  return new Response(Buffer.from(e.arquivoDados), {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${nome}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
