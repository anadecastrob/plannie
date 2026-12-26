import { ErroApi, ok, rota } from "@/lib/api";
import { canaisComResumo, coletasDisponiveis } from "@/lib/marketing";
import { MARCAS, TIPOS_CANAL } from "@/lib/marketing-tipos";

export const dynamic = "force-dynamic";

/** Canais com o resumo de cada métrica (atual, período anterior, variação e série de 90 dias). */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const marca = u.get("marca");
  if (marca && !MARCAS.some((m) => m.id === marca)) throw new ErroApi(400, "marca_invalida", "marca: STUDIO | PESSOAL | CLIENTE.");
  const clienteId = u.get("clienteId");
  const [canais, coleta] = await Promise.all([canaisComResumo({ ...(marca ? { marca } : {}), ...(clienteId ? { clienteId } : {}) }), coletasDisponiveis()]);
  return ok({
    coletaAutomatica: coleta,
    tipos: TIPOS_CANAL.map((t) => ({ id: t.id, nome: t.nome, automatico: !!t.coleta, externo: t.externo ?? null, metricas: t.metricas })),
    canais: canais.map((c) => ({ ...c, metricas: c.metricas.map(({ serie, ...m }) => ({ ...m, serie: u.get("serie") === "1" ? serie : undefined })) })),
  });
});
