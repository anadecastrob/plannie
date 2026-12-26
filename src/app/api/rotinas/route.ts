import { timingSafeEqual } from "node:crypto";

import { copiaDiaria } from "@/lib/copias";
import { db } from "@/lib/db";
import { gerarRecorrentes } from "@/lib/demandas";
import { coletarPendentes } from "@/lib/marketing";
import { limparChecagens, rodarMonitoramento } from "@/lib/monitor";
import { sincronizarPasta } from "@/lib/skills";
import { gerarContasDoMes } from "@/lib/financas";
import { gerarFaturasDoMes, linksDasFaturas } from "@/lib/studio";

export const dynamic = "force-dynamic";

/**
 * Relógio do sistema (chamado a cada minuto pelo próprio servidor, ver
 * src/instrumentation.ts): monitoramento a cada 5 min e, de hora em hora,
 * as faturas e contas do mês, o imposto estimado, as demandas recorrentes,
 * a coleta do marketing, a cópia diária do banco e a limpeza. Só aceita o token criado na partida.
 */
const ultima = globalThis as unknown as { __rotinaHora?: number; __skillsLidas?: boolean };

export async function POST(req: Request) {
  const esperado = process.env.ROTINAS_TOKEN ?? "";
  const veio = req.headers.get("x-rotinas") ?? "";
  if (!esperado || esperado.length !== veio.length || !timingSafeEqual(Buffer.from(esperado), Buffer.from(veio))) {
    return Response.json({ ok: false }, { status: 401 });
  }
  // Na primeira volta depois de subir: as skills da pasta skills/ (as editadas no painel ou pela API não são tocadas).
  if (!ultima.__skillsLidas) {
    ultima.__skillsLidas = true;
    await sincronizarPasta().catch((e) => console.error("[rotinas] skills", e));
  }
  const testados = await rodarMonitoramento();
  let faturas = 0;
  let contas = 0;
  let demandas = 0;
  let copia = false;
  const hora = Math.floor(Date.now() / 3600_000);
  if (ultima.__rotinaHora !== hora) {
    ultima.__rotinaHora = hora;
    faturas = await gerarFaturasDoMes(undefined, true);
    await linksDasFaturas().catch((e) => console.error("[rotinas] links", e));
    contas = await gerarContasDoMes(undefined, true);
    demandas = await gerarRecorrentes().catch((e) => (console.error("[rotinas] demandas", e), 0));
    coletarPendentes();
    copia = await copiaDiaria().catch((e) => (console.error("[rotinas] copia", e), false));
    await limparChecagens();
    await db.atividade.deleteMany({ where: { criadoEm: { lt: new Date(Date.now() - 90 * 86_400_000) } } });
  }
  return Response.json({ ok: true, testados, faturas, contas, demandas, copia });
}
