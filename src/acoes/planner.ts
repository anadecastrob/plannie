"use server";

import { revalidatePath } from "next/cache";

import { ErroApi } from "@/lib/api";
import { ehArea, nomeArea, slugArea } from "@/lib/central-tipos";
import { ehDona, exigirDona404 } from "@/lib/dona";
import { criarLancamentoArea, TETO_LANCAMENTO, temCaixa } from "@/lib/empresas";
import { criarLancamento, mesmaPessoa } from "@/lib/central";
import { db } from "@/lib/db";
import { atualizarDemanda, criarDemanda, ErroDemanda, responsavelPadrao } from "@/lib/demandas";
import { interpretar, PRIVADOS_RAPIDO, type TipoFrase } from "@/lib/frase";
import { sincronizarMetas } from "@/lib/metas";
import { resumoNota } from "@/lib/notas";
import { lerPausados } from "@/lib/pausados";
import { foraDaTela, marcaPausada } from "@/lib/recursos";
import { encaixar, ESQUEMA_BLOCO, ESQUEMA_HABITO } from "@/lib/planner";
import { agoraSP, somarDiasIso } from "@/lib/planner-tipos";
import { ABERTAS } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";

/**
 * Ações das telas novas da Central. Toda mudança passa por aqui e
 * devolve { ok, mensagem } para o toast.
 */

export type Retorno = { ok: boolean; mensagem: string; id?: string };

const iso = (s: unknown) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const erro = (e: unknown): Retorno => {
  if (e instanceof ErroDemanda || e instanceof ErroApi) return { ok: false, mensagem: e.message };
  console.error("[planner]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};
const atualizar = (...extra: string[]) => {
  for (const c of ["/", "/calendario", ...extra]) revalidatePath(c);
};

// ------------------------------------------------------------- blocos do dia

/** Arrastar (ou ←/→ no teclado): muda o horário, encaixado em 15 min. */
export async function moverBloco(id: string, inicio: number, fim: number): Promise<Retorno> {
  await exigirUsuario();
  try {
    const i = encaixar(inicio);
    const dur = Math.max(15, encaixar(fim - inicio));
    if (i < 0 || i + dur > 24 * 60) return { ok: false, mensagem: "Fora do dia." };
    await db.blocoDia.update({ where: { id }, data: { inicio: i, fim: i + dur } });
    atualizar();
    return { ok: true, mensagem: "Horário salvo." };
  } catch (e) {
    return erro(e);
  }
}

export async function criarBloco(d: { dia: string; inicio: number; fim: number; titulo: string; area?: string | null; demandaId?: string | null }): Promise<Retorno> {
  const eu = await exigirUsuario();
  const r = ESQUEMA_BLOCO.safeParse({ ...d, inicio: encaixar(d.inicio), fim: encaixar(d.fim) });
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o bloco." };
  try {
    const b = await db.blocoDia.create({ data: { ...r.data, area: r.data.area ?? null, demandaId: r.data.demandaId ?? null, criadoPor: eu.nome } });
    atualizar();
    return { ok: true, mensagem: "Bloco no seu dia.", id: b.id };
  } catch (e) {
    return erro(e);
  }
}

export async function apagarBloco(id: string): Promise<Retorno> {
  await exigirUsuario();
  await db.blocoDia.deleteMany({ where: { id } });
  atualizar();
  return { ok: true, mensagem: "Bloco tirado do dia." };
}

// ------------------------------------------------------------------- hábitos

/**
 * alternar: feito ou não; mais/menos: soma ou tira 1; minutos: soma o tempo do
 * timer; valor: grava o número (é o que o "Desfazer" usa). Bater a meta conta como feito.
 * pular (v6): grava o dia como pulado (valor 0, pulado = true). Não conta como
 * feito e não quebra a sequência. Qualquer outro modo tira o pulo.
 */
const MODOS_HABITO = ["alternar", "mais", "menos", "minutos", "valor", "pular"] as const;

/** Hábitos são só da dona: outra conta, chave ou sem sessão recebe 404 em todas as ações abaixo. */
export async function marcarHabito(habitoId: string, modo: (typeof MODOS_HABITO)[number], quanto = 0): Promise<Retorno> {
  await exigirDona404();
  if (!MODOS_HABITO.includes(modo)) return { ok: false, mensagem: "Não entendi o que fazer com o hábito." };
  if (typeof quanto !== "number" || !Number.isFinite(quanto) || quanto < 0) return { ok: false, mensagem: "Número inválido." };
  const h = await db.habito.findUnique({ where: { id: habitoId } });
  if (!h) return { ok: false, mensagem: "Hábito não encontrado." };
  const dia = agoraSP().iso;
  if (modo === "pular") {
    await db.marcacaoHabito.upsert({ where: { habitoId_dia: { habitoId, dia } }, update: { valor: 0, pulado: true }, create: { habitoId, dia, valor: 0, pulado: true } });
    atualizar();
    return { ok: true, mensagem: `${h.nome}: pulado hoje. A sequência continua.` };
  }
  const atual = (await db.marcacaoHabito.findUnique({ where: { habitoId_dia: { habitoId, dia } } }))?.valor ?? 0;
  let valor = atual;
  if (modo === "alternar") valor = atual >= h.meta ? 0 : h.meta;
  else if (modo === "mais") valor = Math.min(atual + 1, 24 * 60);
  else if (modo === "menos") valor = Math.max(0, atual - 1);
  else if (modo === "valor") valor = Math.min(Math.max(0, Math.round(quanto) || 0), 24 * 60);
  else valor = Math.min(atual + Math.max(0, Math.round(quanto) || 0), 24 * 60);
  if (valor <= 0) await db.marcacaoHabito.deleteMany({ where: { habitoId, dia } });
  else await db.marcacaoHabito.upsert({ where: { habitoId_dia: { habitoId, dia } }, update: { valor, pulado: false }, create: { habitoId, dia, valor } });
  atualizar();
  const feito = valor >= h.meta;
  return { ok: true, mensagem: feito ? `${h.nome}: floresceu.` : valor === 0 ? `${h.nome}: desmarcado.` : `${h.nome}: ${valor} de ${h.meta}.` };
}

export async function criarHabito(d: { nome: string; tipo: string; meta: number; icone?: string | null; tom: string; detalhe?: string | null }): Promise<Retorno> {
  await exigirDona404();
  const r = ESQUEMA_HABITO.safeParse({ ...d, meta: d.tipo === "check" ? 1 : d.meta });
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o hábito." };
  const ordem = (await db.habito.count()) + 1;
  const h = await db.habito.create({ data: { ...r.data, icone: r.data.icone ?? null, detalhe: r.data.detalhe ?? null, ordem } });
  atualizar();
  return { ok: true, mensagem: "Hábito plantado.", id: h.id };
}

/** v6: "Editar hábito" do menu ···. Muda nome, tipo, meta, ícone, cor e detalhe; as marcações ficam. */
export async function editarHabito(id: string, d: { nome: string; tipo: string; meta: number; icone?: string | null; tom: string; detalhe?: string | null }): Promise<Retorno> {
  await exigirDona404();
  const r = ESQUEMA_HABITO.safeParse({ ...d, meta: d.tipo === "check" ? 1 : d.meta });
  if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o hábito." };
  const n = await db.habito.updateMany({ where: { id }, data: { ...r.data, icone: r.data.icone ?? null, detalhe: r.data.detalhe ?? null } });
  if (!n.count) return { ok: false, mensagem: "Hábito não encontrado." };
  atualizar();
  return { ok: true, mensagem: "Hábito atualizado.", id };
}

export async function arquivarHabito(id: string): Promise<Retorno> {
  await exigirDona404();
  await db.habito.updateMany({ where: { id }, data: { ativo: false } });
  atualizar();
  return { ok: true, mensagem: "Hábito guardado. As marcações ficam." };
}

// ---------------------------------------------------------------------- foco

export async function registrarFoco(d: { inicio: string; minutos: number; titulo?: string | null; habitoId?: string | null }): Promise<Retorno> {
  await exigirUsuario();
  // timer ligado a um hábito: só a dona (outra conta recebe 404 e nada é gravado)
  if (d.habitoId) await exigirDona404();
  const minutos = Math.round(d.minutos);
  if (!(minutos >= 1 && minutos <= 240)) return { ok: false, mensagem: "Sessão curta demais." };
  const inicio = new Date(d.inicio);
  if (Number.isNaN(inicio.getTime())) return { ok: false, mensagem: "Início inválido." };
  await db.sessaoFoco.create({ data: { dia: agoraSP(inicio).iso, inicio, minutos, titulo: d.titulo?.slice(0, 120) || null, habitoId: d.habitoId || null } });
  if (d.habitoId) await marcarHabito(d.habitoId, "minutos", minutos).catch(() => null);
  atualizar();
  return { ok: true, mensagem: `Foco de ${minutos} min guardado.` };
}

// ------------------------------------------------------------ 3 principais

/** Põe (posicao 1–3) ou tira (null) a demanda das 3 principais de um dia. */
export async function destacar(demandaId: string, posicao: number | null, dia?: string): Promise<Retorno> {
  await exigirUsuario();
  const d = iso(dia) ?? agoraSP().iso;
  if (posicao === null) {
    await db.demanda.updateMany({ where: { id: demandaId }, data: { destaque: null, destaqueDia: null } });
  } else {
    const usadas = await db.demanda.findMany({ where: { destaqueDia: d, destaque: { not: null }, id: { not: demandaId } }, select: { destaque: true } });
    const livre = [1, 2, 3].find((n) => !usadas.some((u) => u.destaque === n));
    const lugar = posicao >= 1 && posicao <= 3 && !usadas.some((u) => u.destaque === posicao) ? posicao : livre;
    if (!lugar) return { ok: false, mensagem: "Já tem 3 principais. Tire uma antes." };
    await db.demanda.update({ where: { id: demandaId }, data: { destaque: lugar, destaqueDia: d } });
  }
  atualizar();
  return { ok: true, mensagem: posicao === null ? "Saiu das 3 principais." : "Entrou nas 3 principais." };
}

/** Marcar/desmarcar tarefa feita direto da lista. */
export async function concluir(demandaId: string, feito: boolean): Promise<Retorno> {
  const eu = await exigirUsuario();
  try {
    await atualizarDemanda(demandaId, { status: feito ? "FEITA" : "A_FAZER" }, eu.nome);
    // etapa de meta: marca a etapa (a próxima entra amanhã) ou a sessão da semana
    if (await db.etapaMeta.count({ where: { demandaId } })) {
      if (!feito) {
        const etapa = await db.etapaMeta.findFirst({ where: { demandaId } });
        if (etapa?.diasSemana) {
          // etapa da semana: desfaz só a sessão que esta tarefa marcou
          await db.sessaoEtapa.deleteMany({ where: { etapaId: etapa.id, demandaId } });
        } else if (etapa) {
          await db.etapaMeta.update({ where: { id: etapa.id }, data: { feita: false, feitaEm: null } });
          // a etapa seguinte que já tinha entrado sai do Hoje: uma aberta por meta
          const outras = await db.etapaMeta.findMany({ where: { metaId: etapa.metaId, id: { not: etapa.id }, feita: false, demandaId: { not: null }, diasSemana: null } });
          for (const o of outras) {
            await db.demanda.updateMany({ where: { id: o.demandaId!, status: { notIn: ["FEITA", "CANCELADA"] } }, data: { status: "CANCELADA" } });
            await db.etapaMeta.update({ where: { id: o.id }, data: { demandaId: null } });
          }
        }
      }
      await sincronizarMetas().catch((e) => console.error("[metas]", e));
    }
    atualizar("/precisa", "/demandas", "/planos");
    return { ok: true, mensagem: feito ? "Feito." : "Voltou para a lista." };
  } catch (e) {
    return erro(e);
  }
}

/** Calendário: soltar a tarefa em outro dia muda o prazo. */
export async function moverPrazo(demandaId: string, dia: string): Promise<Retorno> {
  const eu = await exigirUsuario();
  const d = iso(dia);
  if (!d) return { ok: false, mensagem: "Dia inválido." };
  try {
    await atualizarDemanda(demandaId, { prazo: d }, eu.nome);
    atualizar("/demandas");
    return { ok: true, mensagem: "Prazo mudado." };
  } catch (e) {
    return erro(e);
  }
}

// -------------------------------------------------------------------- notas

/** "nota: …" e o campo do Hoje: vai para Notas. Só a dona escreve e lê (rodada 2: outra conta recebe 404). */
export async function criarNota(texto: string, area: string | null = null): Promise<Retorno> {
  const eu = await exigirDona404();
  const t = texto.trim().slice(0, 20_000);
  if (!t) return { ok: false, mensagem: "Escreva a nota." };
  try {
    const n = await db.nota.create({ data: { texto: t, area: ehArea(area) ? area : null, criadoPor: eu.nome } });
    atualizar("/notas");
    return { ok: true, mensagem: "Nota guardada em Notas.", id: n.id };
  } catch (e) {
    return erro(e);
  }
}

// ---------------------------------------------------------- adicionar rápido

/** Salva o que o interpretador entendeu. Só roda quando a dona confirma. */
export async function salvarRapido(texto: string, forcar: TipoFrase | null): Promise<Retorno> {
  const eu = await exigirUsuario();
  const hoje = agoraSP().iso;
  const f = interpretar(texto, hoje, forcar);
  if (!f.titulo) return { ok: false, mensagem: "Escreva o que é." };
  // nota, hábito e conta gravam em áreas só da dona: outra conta recebe 404 (a tela nem oferece)
  if (PRIVADOS_RAPIDO.includes(f.tipo)) await exigirDona404();
  try {
    if (f.tipo === "nota") return await criarNota(f.titulo, f.area);
    if (f.tipo === "bloco") {
      const ini = f.inicio ?? encaixar(agoraSP().minutos + 15);
      return await criarBloco({ dia: f.data ?? hoje, inicio: ini, fim: f.fim ?? ini + 60, titulo: f.titulo, area: f.area });
    }
    if (f.tipo === "habito") return await criarHabito({ nome: f.titulo, tipo: "check", meta: 1, tom: "broto" });
    if (f.tipo === "conta") {
      if (!f.valor) return { ok: false, mensagem: "Conta precisa de valor (ex.: R$ 180)." };
      if (f.area && temCaixa(f.area)) {
        // Conta de empresa vai para o fluxo de caixa dela, separado do pessoal (só a dona).
        if (!(await ehDona())) return { ok: false, mensagem: "Só a dona do painel lança no caixa das empresas." };
        await criarLancamentoArea({ area: f.area, frente: null, tipo: "SAIDA", descricao: f.titulo.slice(0, 120), valor: Math.min(f.valor, TETO_LANCAMENTO), dia: f.data ?? hoje, realizado: false }, eu.nome);
        atualizar(`/area/${slugArea(f.area)}`);
        return { ok: true, mensagem: `Conta lançada no fluxo de caixa: ${nomeArea(f.area)} (prevista).` };
      }
      if (!(await ehDona())) return { ok: false, mensagem: "Só a dona do painel lança nas Finanças pessoais." };
      await criarLancamento({ tipo: "SAIDA", descricao: f.titulo.slice(0, 160), categoria: "Outros", valor: f.valor, vencimento: f.data ?? hoje }, eu.nome);
      atualizar("/financeiro/pessoal", "/dinheiro");
      return { ok: true, mensagem: "Conta lançada nas Finanças pessoais." };
    }
    const d = await criarDemanda({ titulo: f.titulo.slice(0, 160), prazo: f.data ?? null, area: f.area, responsavel: await responsavelPadrao() }, eu.nome);
    atualizar("/demandas");
    return { ok: true, mensagem: f.data ? "Tarefa criada com prazo." : "Tarefa criada.", id: d.id };
  } catch (e) {
    return erro(e);
  }
}

// --------------------------------------------------------------------- busca

export type Achado = { tipo: "demanda" | "nota" | "post"; id: string; titulo: string; sub: string; href: string };

/** ⌘K: procura nas demandas, na Entrada (notas) e nos posts. */
export async function buscar(q: string): Promise<Achado[]> {
  await exigirUsuario();
  const dona = await ehDona();
  const termo = q.trim().slice(0, 80);
  if (termo.length < 2) return [];
  const [pausados, dsTodas, es, psTodos, ns] = await Promise.all([
    lerPausados(),
    db.demanda.findMany({ where: { titulo: { contains: termo } }, orderBy: { atualizadoEm: "desc" }, take: 60, select: { id: true, titulo: true, status: true, responsavel: true, frente: true, descricao: true } }),
    db.entrada.findMany({ where: { texto: { contains: termo } }, orderBy: { criadoEm: "desc" }, take: 4, select: { id: true, texto: true, situacao: true } }),
    db.post.findMany({ where: { titulo: { contains: termo } }, orderBy: { atualizadoEm: "desc" }, take: 40, select: { id: true, titulo: true, rede: true, status: true, marca: true } }),
    dona ? db.nota.findMany({ where: { arquivadaEm: null, OR: [{ titulo: { contains: termo } }, { texto: { contains: termo } }] }, orderBy: { atualizadoEm: "desc" }, take: 5, select: { id: true, titulo: true, texto: true } }) : Promise.resolve([]),
  ]);
  const ds = dsTodas.filter((d) => !foraDaTela(d, pausados)).slice(0, 6);
  const ps = psTodos.filter((p) => !marcaPausada(p.marca, pausados)).slice(0, 4);
  return [
    ...ds.map((d) => ({ tipo: "demanda" as const, id: d.id, titulo: d.titulo, sub: `${d.responsavel} · ${ABERTAS.includes(d.status as (typeof ABERTAS)[number]) ? "aberta" : d.status === "FEITA" ? "feita" : "fechada"}`, href: `/demandas/${d.id}` })),
    ...ns.map((n) => ({ tipo: "nota" as const, id: n.id, titulo: n.titulo || resumoNota(n.texto, 90), sub: "Notas", href: `/notas?n=${n.id}` })),
    ...es.map((e) => ({ tipo: "nota" as const, id: e.id, titulo: (e.texto ?? "").slice(0, 90), sub: "Entrada", href: "/entrada" })),
    ...ps.map((p) => ({ tipo: "post" as const, id: p.id, titulo: p.titulo, sub: `Post · ${p.rede}`, href: `/conteudo/posts/${p.id}` })),
  ];
}

// -------------------------------------------------------------- fechar o dia

export async function dadosFecharDia() {
  await exigirUsuario();
  const titular = await responsavelPadrao();
  const hoje = agoraSP().iso;
  const inicioHoje = new Date(`${hoje}T03:00:00.000Z`);
  const fimHoje = new Date(`${hoje}T12:00:00.000Z`);
  const [pausados, feitasTodas, abertasTodas, habitos] = await Promise.all([
    lerPausados(),
    db.demanda.findMany({ where: { status: "FEITA", concluidaEm: { gte: inicioHoje } }, select: { id: true, titulo: true, responsavel: true, frente: true, descricao: true }, take: 50 }),
    db.demanda.findMany({ where: { status: { in: [...ABERTAS] } }, select: { id: true, titulo: true, responsavel: true, prazo: true, destaque: true, destaqueDia: true, frente: true, descricao: true }, take: 500 }),
    db.marcacaoHabito.count({ where: { dia: hoje, pulado: false } }),
  ]);
  const feitas = feitasTodas.filter((d) => !foraDaTela(d, pausados));
  const minhas = abertasTodas.filter((d) => !foraDaTela(d, pausados) && mesmaPessoa(d.responsavel, titular));
  return {
    feitas: feitas.filter((d) => mesmaPessoa(d.responsavel, titular)).map((d) => ({ id: d.id, titulo: d.titulo })),
    pendentesHoje: minhas.filter((d) => d.prazo && d.prazo <= fimHoje).map((d) => ({ id: d.id, titulo: d.titulo })),
    candidatasAmanha: minhas.slice(0, 40).map((d) => ({ id: d.id, titulo: d.titulo, jaAmanha: d.destaqueDia === somarDiasIso(hoje, 1) })),
    habitosMarcados: habitos,
  };
}

/** Passa o que ficou para amanhã e escolhe as 3 de amanhã. Só roda no botão. */
export async function fecharDia(d: { passar: string[]; tresDeAmanha: string[] }): Promise<Retorno> {
  const eu = await exigirUsuario();
  const amanha = somarDiasIso(agoraSP().iso, 1);
  try {
    for (const id of d.passar.slice(0, 50)) await atualizarDemanda(id, { prazo: amanha }, eu.nome);
    await db.demanda.updateMany({ where: { destaqueDia: amanha }, data: { destaque: null, destaqueDia: null } });
    let n = 1;
    for (const id of d.tresDeAmanha.slice(0, 3)) await db.demanda.update({ where: { id }, data: { destaque: n++, destaqueDia: amanha } });
    atualizar("/demandas");
    return { ok: true, mensagem: "Dia fechado. Boa noite." };
  } catch (e) {
    return erro(e);
  }
}
