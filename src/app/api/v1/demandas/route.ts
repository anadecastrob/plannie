import { corpo, ErroApi, ok, rota } from "@/lib/api";
import {
  comoErroApi,
  contarVisoes,
  criarDemanda,
  ehVisao,
  ESQUEMA_DEMANDA,
  listarDemandas,
} from "@/lib/demandas";

export const dynamic = "force-dynamic";

/** Demandas por visão (hoje, semana, atrasadas, aguardando, abertas, feitas) e filtros. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const visao = u.get("visao");
  if (visao && !ehVisao(visao))
    throw new ErroApi(
      400,
      "visao_invalida",
      "visao: hoje | semana | atrasadas | aguardando | abertas | feitas.",
    );
  const filtros = {
    clienteId: u.get("clienteId"),
    responsavel: u.get("responsavel"),
  };
  const [demandas, contagem] = await Promise.all([
    listarDemandas({
      visao: (visao as never) ?? "abertas",
      ...filtros,
      projetoId: u.get("projetoId"),
      status: u.get("status"),
      q: u.get("q"),
      limite: Number(u.get("limite")) || 100,
    }),
    contarVisoes(filtros),
  ]);
  return ok({ visao: visao ?? "abertas", contagem, demandas });
});

/** Cria uma demanda. Sem responsável, fica com a dona. */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA_DEMANDA);
  const demanda = await criarDemanda(d, quem.nome).catch(comoErroApi);
  return ok({ demanda }, 201);
});
