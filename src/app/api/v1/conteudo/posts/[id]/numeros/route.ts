import { corpo, ok, rota } from "@/lib/api";
import { conteudoComoErroApi, ESQUEMA_NUMEROS, registrarNumeros } from "@/lib/conteudo";

export const dynamic = "force-dynamic";

/** Números acumulados do post até o dia. O mesmo dia de novo atualiza. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, ESQUEMA_NUMEROS);
  return ok({ numeros: await registrarNumeros(id, d, quem.nome).catch(conteudoComoErroApi) }, 201);
});
