import { ErroApi, ok, rota } from "@/lib/api";
import { apagarMidia, retirarAprovacao } from "@/lib/conteudo";
import { db } from "@/lib/db";
import { ErroMidia, guardarMidia } from "@/lib/midias";

export const dynamic = "force-dynamic";

/** O arquivo vai cru no corpo: curl -T arquivo.jpg "…/midias?nome=tela1.jpg&ordem=0&alt=…". */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  if (!(await db.post.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Post não encontrado.");
  const u = new URL(req.url).searchParams;
  const ordem = u.get("ordem");
  const nome = u.get("nome") || "arquivo";
  // Mesmo nome no mesmo post: devolve o que já está lá (subir de novo não duplica).
  const ja = await db.midia.findFirst({ where: { postId: id, nome: nome.slice(0, 160) } });
  if (ja && u.get("trocar") !== "1") {
    await req.body?.cancel().catch(() => null);
    return ok({ midia: ja, novo: false });
  }
  try {
    const midia = await guardarMidia(id, req.body, { nome, ordem: ordem && /^\d{1,3}$/.test(ordem) ? Number(ordem) : ja?.ordem, capa: u.get("capa") === "1" || ja?.capa, alt: u.get("alt") ?? ja?.alt });
    if (ja) await apagarMidia(ja.id, quem.nome);
    if (quem.tipo === "chave") await retirarAprovacao(id, quem.nome, "os arquivos mudaram depois");
    await db.conteudoEvento.create({ data: { postId: id, quem: quem.nome, tipo: "MUDOU", texto: `arquivo enviado: ${midia.nome}` } });
    return ok({ midia, novo: true }, 201);
  } catch (e) {
    if (e instanceof ErroMidia) throw new ErroApi(400, "arquivo_invalido", e.message);
    throw e;
  }
});
export const PUT = POST;
