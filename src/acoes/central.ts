"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { ErroApi } from "@/lib/api";
import { criarLancamento, editarLancamento, ESQUEMA_LANCAMENTO, triarEntrada } from "@/lib/central";
import { ehArea, IDS_SITUACAO, type SituacaoEntrada } from "@/lib/central-tipos";
import { lerReais } from "@/lib/datas";
import { db } from "@/lib/db";
import { criarDemanda } from "@/lib/demandas";
import { ehDona } from "@/lib/dona";
import { exigirUsuario } from "@/lib/sessao";

/** Finanças pessoais: só a dona pela tela. Um agente usa a chave da API, que não muda. */
const SO_DONA = "Só a dona do painel mexe nas Finanças pessoais.";

const atualizar = () => {
  for (const c of ["/", "/entrada", "/financeiro", "/dinheiro", "/calendario"]) revalidatePath(c);
};

/** Triagem feita pela dona na tela: muda a situação e a área. */
export async function mudarEntrada(id: string, situacao: string, f?: FormData) {
  const eu = await exigirUsuario();
  if (!IDS_SITUACAO.includes(situacao as SituacaoEntrada)) return;
  const area = f?.get("area");
  await triarEntrada(id, { situacao: situacao as SituacaoEntrada, ...(typeof area === "string" ? { area: ehArea(area) ? area : null } : {}) }, eu.nome);
  atualizar();
}

/** Vira tarefa da dona (com a área escolhida) e liga o item à demanda. */
export async function virarTarefa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const eu = await exigirUsuario();
  const e = await db.entrada.findUnique({ where: { id }, select: { texto: true, arquivoNome: true } });
  if (!e) return { ok: false, mensagem: "Item não encontrado." };
  const titulo = String(f.get("titulo") ?? "").trim() || e.texto || e.arquivoNome || "Item da Entrada";
  const area = String(f.get("area") ?? "");
  const d = await criarDemanda(
    {
      titulo: titulo.slice(0, 160),
      descricao: [e.texto && e.texto !== titulo ? e.texto : null, e.arquivoNome ? `Arquivo na Entrada: /api/v1/entradas/${id}/arquivo` : null].filter(Boolean).join("\n\n") || null,
      area: ehArea(area) ? area : null,
      responsavel: String(f.get("responsavel") ?? "").trim() || null,
    },
    eu.nome,
  );
  await triarEntrada(id, { situacao: "VIROU_TAREFA", demandaId: d.id, area: ehArea(area) ? area : undefined }, eu.nome);
  atualizar();
  revalidatePath("/demandas");
  return { ok: true, mensagem: "Virou tarefa." };
}

export async function apagarEntrada(id: string) {
  await exigirUsuario();
  await db.entrada.deleteMany({ where: { id } });
  atualizar();
}

// ------------------------------------------------------- financeiro pessoal

export async function lancar(_: Resultado, f: FormData): Promise<Resultado> {
  if (!(await ehDona())) return { ok: false, mensagem: SO_DONA };
  const eu = await exigirUsuario();
  const r = ESQUEMA_LANCAMENTO.safeParse({
    tipo: f.get("tipo"),
    descricao: String(f.get("descricao") ?? ""),
    categoria: String(f.get("categoria") ?? "Outros"),
    valor: lerReais(f.get("valor")) ?? 0,
    vencimento: String(f.get("vencimento") ?? ""),
    pago: f.get("pago") === "on",
  });
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira os campos." };
  await criarLancamento(r.data, eu.nome);
  atualizar();
  return { ok: true, mensagem: "Lançado." };
}

export async function marcarPagoPessoal(id: string, pago: boolean): Promise<Resultado> {
  if (!(await ehDona())) return { ok: false, mensagem: SO_DONA };
  try {
    await editarLancamento(id, { pago });
  } catch (e) {
    if (!(e instanceof ErroApi)) throw e;
    return { ok: false, mensagem: e.message };
  }
  atualizar();
  return { ok: true, mensagem: pago ? "Marcada como paga." : "Voltou para pendente." };
}

export async function apagarLancamento(id: string): Promise<Resultado> {
  if (!(await ehDona())) return { ok: false, mensagem: SO_DONA };
  await db.lancamentoPessoal.deleteMany({ where: { id } });
  atualizar();
  return { ok: true, mensagem: "Apagado." };
}
