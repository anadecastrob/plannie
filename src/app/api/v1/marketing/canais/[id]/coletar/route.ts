import { ErroApi, ok, rota } from "@/lib/api";
import { coletarCanal } from "@/lib/marketing";

export const dynamic = "force-dynamic";

/** Busca os números agora (só canais com coleta automática). Pode levar até 1 minuto. */
export const POST = rota<{ id: string }>(async (_req, _q, { id }) => {
  const r = await coletarCanal(id);
  if (!r.ok) throw new ErroApi(r.mensagem.includes("não encontrado") ? 404 : 409, "coleta_falhou", r.mensagem);
  return ok({ mensagem: r.mensagem });
});
