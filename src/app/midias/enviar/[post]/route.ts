import { db } from "@/lib/db";
import { ErroMidia, guardarMidia } from "@/lib/midias";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Envio pela tela: o arquivo vai cru no corpo. Só do próprio painel (mesma origem). */
export async function POST(req: Request, { params }: { params: Promise<{ post: string }> }) {
  const eu = await usuarioAtual();
  if (!eu) return Response.json({ ok: false, mensagem: "Entre no painel." }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ ok: false, mensagem: "Pedido recusado." }, { status: 403 });
  const { post } = await params;
  if (!(await db.post.findUnique({ where: { id: post }, select: { id: true } }))) return Response.json({ ok: false, mensagem: "Post não encontrado." }, { status: 404 });
  const u = new URL(req.url).searchParams;
  try {
    const m = await guardarMidia(post, req.body, { nome: u.get("nome") || "arquivo", capa: u.get("capa") === "1" });
    await db.conteudoEvento.create({ data: { postId: post, quem: eu.nome, tipo: "MUDOU", texto: `arquivo enviado: ${m.nome}` } });
    return Response.json({ ok: true, id: m.id });
  } catch (e) {
    if (e instanceof ErroMidia) return Response.json({ ok: false, mensagem: e.message }, { status: 400 });
    console.error("[midias]", e);
    return Response.json({ ok: false, mensagem: "Não deu para guardar o arquivo." }, { status: 500 });
  }
}
