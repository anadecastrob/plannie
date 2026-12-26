import { ok, rota } from "@/lib/api";
import { competenciaDe, ehCompetencia, hoje, limitesMes } from "@/lib/datas";
import { db } from "@/lib/db";
import { impostoAGuardar, INCLUI_DESPESA, prepararMes, resumoSaidas } from "@/lib/financas";
import { resumoDoMes } from "@/lib/studio";

export const dynamic = "force-dynamic";

export const GET = rota(async (req) => {
  const m = new URL(req.url).searchParams.get("mes");
  const comp = ehCompetencia(m) ? m : competenciaDe();
  await prepararMes();
  const { inicio, fim } = limitesMes(comp);
  const incl = { cliente: { select: { id: true, nome: true, whatsapp: true } } };
  const [resumo, saidas, imposto, doMes, atrasadas, contas, contasAtrasadas] = await Promise.all([
    resumoDoMes(comp),
    resumoSaidas(comp),
    impostoAGuardar(comp),
    db.fatura.findMany({ where: { vencimento: { gte: inicio, lte: fim } }, orderBy: { vencimento: "asc" }, include: incl }),
    db.fatura.findMany({ where: { status: "PENDENTE", vencimento: { lt: hoje() } }, orderBy: { vencimento: "asc" }, include: incl }),
    db.despesa.findMany({ where: { status: { not: "CANCELADA" }, vencimento: { gte: inicio, lte: fim } }, orderBy: { vencimento: "asc" }, include: INCLUI_DESPESA }),
    db.despesa.findMany({ where: { status: "PENDENTE", vencimento: { lt: hoje() } }, orderBy: { vencimento: "asc" }, include: INCLUI_DESPESA }),
  ]);
  const caixa = { entrou: resumo.recebido.valor, saiu: saidas.pago.valor, sobrou: resumo.recebido.valor - saidas.pago.valor };
  return ok({ mes: comp, caixa, resumo, saidas, impostoAGuardar: imposto, faturas: doMes, atrasadas, contas, contasAtrasadas });
});
