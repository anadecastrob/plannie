import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { criarLancamento, ESQUEMA_LANCAMENTO, resumoPessoal } from "@/lib/central";
import { competenciaDe, ehCompetencia } from "@/lib/datas";

export const dynamic = "force-dynamic";

/** Financeiro pessoal do mês (?mes=AAAA-MM): resumo e lançamentos. Pede a permissão "pessoal". */
export const GET = rota(async (req) => {
  const mes = new URL(req.url).searchParams.get("mes") ?? competenciaDe();
  if (!ehCompetencia(mes)) throw new ErroApi(400, "mes_invalido", "mes no formato AAAA-MM.");
  const { lancamentos, ...resumo } = await resumoPessoal(mes);
  return ok({ resumo, lancamentos });
});

/** { tipo: ENTRADA|SAIDA, descricao, categoria, valor (centavos), vencimento (AAAA-MM-DD), pago? } */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA_LANCAMENTO);
  return ok({ lancamento: await criarLancamento(d, quem.nome) }, 201);
});
