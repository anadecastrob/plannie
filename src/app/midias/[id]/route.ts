import { entregarMidia } from "@/lib/midias";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Imagem ou vídeo de um post (só quem entra no painel). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioAtual())) return new Response("Entre no painel.", { status: 401 });
  return entregarMidia(req, (await params).id);
}
