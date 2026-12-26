"use server";

import { revalidatePath } from "next/cache";

import type { Retorno } from "@/acoes/planner";
import { criarEntrada } from "@/lib/central";
import { db } from "@/lib/db";
import { atualizarDemanda } from "@/lib/demandas";
import { ehDona } from "@/lib/dona";
import { diasDe } from "@/lib/etapas-semana";
import { dadosRevisao, ESQUEMA_META, lerRespostas, prefixoDeuCerto, type Respostas, semanaRevisada, semPrivados, sincronizarMetas } from "@/lib/metas";
import { agoraSP } from "@/lib/planner-tipos";
import { exigirUsuario } from "@/lib/sessao";

/** Ações de Planos: metas, etapas e a revisão da semana. */

const atualizar = () => {
  for (const c of ["/planos", "/", "/calendario", "/precisa"]) revalidatePath(c);
};
const falha = (e: unknown): Retorno => {
  console.error("[metas]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};

export async function dadosMeta(id: string) {
  await exigirUsuario();
  const m = await db.meta.findUnique({ where: { id }, include: { etapas: { orderBy: { ordem: "asc" } } } });
  if (!m) return null;
  return { ...m, etapas: m.etapas.map((e) => ({ id: e.id, texto: e.texto, feita: e.feita, dias: diasDe(e.diasSemana) })) };
}

/** "1,3,5" para gravar (vazio = etapa única). */
const gravarDias = (dias: number[]) => (dias.length ? [...new Set(dias)].sort((a, b) => a - b).join(",") : null);

/** Cria (sem id) ou edita a meta. Na edição, etapas feitas continuam feitas se o texto não mudar. */
export async function salvarMeta(d: unknown, id?: string): Promise<Retorno> {
  await exigirUsuario();
  const r = ESQUEMA_META.safeParse(d);
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira a meta." };
  const v = r.data;
  const hoje = agoraSP().iso;
  const dados = { nome: v.nome, porque: v.porque || null, icone: v.icone, area: v.area, prazo: v.prazo || null, medida: v.medida, atual: v.atual, alvo: v.medida === "numero" ? (v.alvo ?? null) : null, unidade: v.unidade || null, tom: v.tom, levarAoHoje: v.levarAoHoje };
  try {
    if (!id) {
      const ordem = await db.meta.count();
      const m = await db.meta.create({ data: { ...dados, ordem, etapas: { create: v.medida === "etapas" ? v.etapas.map((e, i) => ({ texto: e.texto, ordem: i, diasSemana: gravarDias(e.dias), semanalDesde: e.dias.length ? hoje : null })) : [] } } });
      await sincronizarMetas();
      atualizar();
      return { ok: true, mensagem: v.medida === "etapas" && v.levarAoHoje ? "Meta criada. A primeira etapa está no Hoje." : "Meta criada.", id: m.id };
    }
    const atual = await db.meta.findUnique({ where: { id }, include: { etapas: { orderBy: { ordem: "asc" } } } });
    if (!atual) return { ok: false, mensagem: "Meta não encontrada." };
    await db.meta.update({ where: { id }, data: dados });
    if (v.medida === "etapas") {
      const usadas = new Set<string>();
      for (const [i, { texto, dias }] of v.etapas.entries()) {
        const igual = atual.etapas.find((e) => e.texto === texto && !usadas.has(e.id));
        const diasSemana = gravarDias(dias);
        if (igual) {
          usadas.add(igual.id);
          const mudou = (igual.diasSemana ?? null) !== diasSemana;
          // virou da semana: conta a partir de hoje; virou única: começa de novo (as sessões ficam guardadas)
          const tipo = mudou ? { diasSemana, semanalDesde: diasSemana ? (igual.diasSemana ? igual.semanalDesde : hoje) : null, ...(diasSemana && !igual.diasSemana ? { feita: false, feitaEm: null } : {}) } : {};
          if (mudou && igual.demandaId && !igual.feita) {
            // a tarefa aberta era do outro tipo: sai do Hoje e a sincronização manda a certa
            await db.demanda.updateMany({ where: { id: igual.demandaId, status: { notIn: ["FEITA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
            Object.assign(tipo, { demandaId: null });
          }
          await db.etapaMeta.update({ where: { id: igual.id }, data: { ordem: i, ...tipo } });
        } else await db.etapaMeta.create({ data: { metaId: id, texto, ordem: i, diasSemana, semanalDesde: diasSemana ? hoje : null } });
      }
      const sair = atual.etapas.filter((e) => !usadas.has(e.id));
      for (const e of sair) if (e.demandaId && !e.feita) await db.demanda.updateMany({ where: { id: e.demandaId, status: { notIn: ["FEITA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
      await db.etapaMeta.deleteMany({ where: { id: { in: sair.map((e) => e.id) } } });
    }
    if (!v.levarAoHoje) await soltarDemandas(id);
    await sincronizarMetas();
    atualizar();
    return { ok: true, mensagem: "Meta salva.", id };
  } catch (e) {
    return falha(e);
  }
}

/** Tira do Hoje as demandas abertas da meta (desligou a chave ou guardou a meta). */
async function soltarDemandas(metaId: string, exceto?: string) {
  // com "exceto", só as etapas únicas (as da semana andam juntas, cada uma com a sua tarefa)
  const etapas = await db.etapaMeta.findMany({ where: { metaId, feita: false, demandaId: { not: null }, ...(exceto ? { id: { not: exceto }, diasSemana: null } : {}) } });
  for (const e of etapas) {
    await db.demanda.updateMany({ where: { id: e.demandaId!, status: { notIn: ["FEITA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
    await db.etapaMeta.update({ where: { id: e.id }, data: { demandaId: null } });
  }
}

export async function marcarEtapa(id: string, feita: boolean): Promise<Retorno> {
  const eu = await exigirUsuario();
  try {
    const e = await db.etapaMeta.findUnique({ where: { id } });
    if (!e) return { ok: false, mensagem: "Etapa não encontrada." };
    if (e.diasSemana) return marcarSessao(id, feita);
    await db.etapaMeta.update({ where: { id }, data: { feita, feitaEm: feita ? new Date() : null } });
    if (e.demandaId) {
      const d = await db.demanda.findUnique({ where: { id: e.demandaId }, select: { status: true } });
      if (d && feita && d.status !== "FEITA" && d.status !== "CANCELADA") await atualizarDemanda(e.demandaId, { status: "FEITA" }, eu.nome);
      if (d && !feita && d.status === "FEITA") {
        await atualizarDemanda(e.demandaId, { status: "A_FAZER" }, eu.nome);
        await soltarDemandas(e.metaId, e.id); // volta a ser a única aberta da meta
      }
    }
    await sincronizarMetas();
    atualizar();
    return { ok: true, mensagem: feita ? "Etapa feita. A próxima entra amanhã." : "Etapa reaberta." };
  } catch (err) {
    return falha(err);
  }
}

/** Etapa da semana: marcar (ou desmarcar) a sessão de hoje. Fecha (ou reabre) a tarefa do Hoje dela. */
export async function marcarSessao(id: string, feito: boolean): Promise<Retorno> {
  const eu = await exigirUsuario();
  try {
    const e = await db.etapaMeta.findUnique({ where: { id } });
    if (!e || !e.diasSemana) return { ok: false, mensagem: "Etapa não encontrada." };
    const dia = agoraSP().iso;
    const d = e.demandaId ? await db.demanda.findUnique({ where: { id: e.demandaId }, select: { id: true, status: true } }) : null;
    if (feito) {
      const aberta = d && d.status !== "FEITA" && d.status !== "CANCELADA";
      await db.sessaoEtapa.upsert({ where: { etapaId_dia: { etapaId: id, dia } }, create: { etapaId: id, dia, demandaId: aberta ? d.id : null }, update: {} });
      if (aberta) await atualizarDemanda(d.id, { status: "FEITA" }, eu.nome);
    } else {
      const s = await db.sessaoEtapa.findUnique({ where: { etapaId_dia: { etapaId: id, dia } } });
      if (s) {
        await db.sessaoEtapa.delete({ where: { id: s.id } });
        // a tarefa de hoje volta para o Hoje
        if (s.demandaId && d && d.id === s.demandaId && d.status === "FEITA") await atualizarDemanda(d.id, { status: "A_FAZER" }, eu.nome);
      }
    }
    await sincronizarMetas();
    atualizar();
    return { ok: true, mensagem: feito ? "Feito hoje. Conta para a semana." : "Desmarcado." };
  } catch (err) {
    return falha(err);
  }
}

export async function atualizarNumero(id: string, atual: number): Promise<Retorno> {
  await exigirUsuario();
  if (typeof atual !== "number" || !Number.isFinite(atual) || atual < 0 || atual >= 1e12) return { ok: false, mensagem: "Escreva só o número, por exemplo 2500." };
  const r = await db.meta.updateMany({ where: { id, medida: "numero" }, data: { atual } });
  if (!r.count) return { ok: false, mensagem: "Meta não encontrada." };
  atualizar();
  return { ok: true, mensagem: "Número atualizado." };
}

export async function guardarMeta(id: string): Promise<Retorno> {
  await exigirUsuario();
  try {
    await soltarDemandas(id);
    await db.meta.updateMany({ where: { id }, data: { ativa: false } });
    atualizar();
    return { ok: true, mensagem: "Meta guardada. As etapas ficam." };
  } catch (e) {
    return falha(e);
  }
}

export async function reativarMeta(id: string): Promise<Retorno> {
  await exigirUsuario();
  await db.meta.updateMany({ where: { id }, data: { ativa: true } });
  await sincronizarMetas();
  atualizar();
  return { ok: true, mensagem: "Meta de volta." };
}

// ------------------------------------------------------------- revisão

export async function abrirRevisao() {
  await exigirUsuario();
  return dadosRevisao(await ehDona());
}

/**
 * Guarda o passo atual e as respostas (para parar e voltar depois).
 * "O que deu certo?" vai só para o Diário da dona: em RevisaoSemana fica apenas o id da entrada.
 * O rascunho do caderno fica guardado só quando é a dona. Outra conta não grava nem lê esses campos.
 */
export async function salvarRevisao(passo: number, respostas: Respostas, concluir = false): Promise<Retorno> {
  await exigirUsuario();
  const dona = await ehDona();
  const semana = semanaRevisada();
  try {
    const ja = await db.revisaoSemana.findUnique({ where: { semana } });
    const antes = lerRespostas(ja?.respostas);
    const veio = respostas && typeof respostas === "object" ? respostas : {};
    const r: Respostas = { ...semPrivados(antes), ...semPrivados(veio) };
    // o que já estava guardado da dona continua (outra conta não apaga nem troca)
    if (antes.diarioId) r.diarioId = antes.diarioId;
    if (antes.caderno) r.caderno = antes.caderno;
    if (dona) {
      if (typeof veio.caderno === "string") {
        const c = veio.caderno.slice(0, 6000);
        if (c.trim()) r.caderno = c;
        else delete r.caderno;
      }
      if (typeof veio.deuCerto === "string") {
        const deu = veio.deuCerto.trim().slice(0, 1000);
        const prefixo = prefixoDeuCerto(semana);
        const existe = (antes.diarioId ? await db.entradaDiario.findUnique({ where: { id: antes.diarioId } }) : null) ?? (await db.entradaDiario.findFirst({ where: { tipo: "deu-certo", texto: { startsWith: prefixo } } }));
        if (deu) {
          const texto = `${prefixo}${deu}`;
          if (existe) {
            if (existe.texto !== texto) await db.entradaDiario.update({ where: { id: existe.id }, data: { texto } });
            r.diarioId = existe.id;
          } else r.diarioId = (await db.entradaDiario.create({ data: { dia: agoraSP().iso, tipo: "deu-certo", texto } })).id;
        } else if (existe) {
          // apagou a resposta: sai do Diário também
          await db.entradaDiario.delete({ where: { id: existe.id } });
          delete r.diarioId;
        }
      }
    }
    const p = Math.max(0, Math.min(4, Math.round(Number(passo) || 0)));
    const json = JSON.stringify(r).slice(0, 20000);
    await db.revisaoSemana.upsert({
      where: { semana },
      update: { passo: p, respostas: json, ...(concluir ? { concluidaEm: new Date() } : {}) },
      create: { semana, passo: p, respostas: json, concluidaEm: concluir ? new Date() : null },
    });
    revalidatePath("/planos");
    return { ok: true, mensagem: concluir ? "Revisão feita. Boa semana." : "Revisão guardada. Dá para voltar depois." };
  } catch (e) {
    return falha(e);
  }
}

/** Passo 2: cada linha do caderno vira um item na Entrada. */
export async function esvaziarCaderno(texto: string): Promise<Retorno> {
  const eu = await exigirUsuario();
  const linhas = String(texto ?? "")
    .split(/\n+/)
    .map((l) => l.replace(/^[-•*\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 40);
  if (!linhas.length) return { ok: false, mensagem: "Escreva uma coisa por linha." };
  try {
    for (const l of linhas) await criarEntrada({ texto: l }, eu.nome);
    // o rascunho guardado (só da dona) já foi para a Entrada: some daqui
    if (await ehDona()) {
      const semana = semanaRevisada();
      const ja = await db.revisaoSemana.findUnique({ where: { semana } });
      const r = lerRespostas(ja?.respostas);
      if (ja && r.caderno) {
        delete r.caderno;
        await db.revisaoSemana.update({ where: { semana }, data: { respostas: JSON.stringify(r) } });
      }
    }
    for (const c of ["/entrada", "/", "/planos"]) revalidatePath(c);
    return { ok: true, mensagem: linhas.length === 1 ? "1 item foi para a Entrada." : `${linhas.length} itens foram para a Entrada.` };
  } catch (e) {
    return falha(e);
  }
}
