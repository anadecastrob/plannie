"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { marcarHabito, type Retorno } from "@/acoes/planner";
import { gravarAjustesBiblioteca, lerAjustesBiblioteca } from "@/lib/biblioteca";
import { db } from "@/lib/db";
import { ErroDona, exigirDonaAcao } from "@/lib/dona";
import { agoraSP, TONS } from "@/lib/planner-tipos";

/** Biblioteca. Só a dona. */

const LENDO_MAX = 3;
const falha = (e: unknown): Retorno => {
  if (e instanceof ErroDona) return { ok: false, mensagem: e.message };
  console.error("[biblioteca]", e);
  return { ok: false, mensagem: "Não consegui salvar. Tente de novo." };
};
const pronto = (mensagem: string, id?: string): Retorno => {
  revalidatePath("/biblioteca");
  revalidatePath("/pixels");
  return { ok: true, mensagem, id };
};

const ESQUEMA = z.object({
  titulo: z.string().trim().min(1, "Escreva o título.").max(120, "Título longo demais."),
  autor: z.string().trim().max(80).nullish(),
  paginas: z.number({ error: "Páginas em número." }).min(1, "Páginas a partir de 1.").max(20_000, "Páginas demais.").int("Páginas em número inteiro.").nullish(),
  tom: z.enum(TONS),
  desenho: z.number().int().min(1).max(6),
});

const cheio = async () => (await db.livro.count({ where: { estado: "LENDO" } })) >= LENDO_MAX;
const CHEIO: Retorno = { ok: false, mensagem: "Já tem 3 livros em Lendo agora. Termine ou pare um antes." };

export async function salvarLivro(d: { titulo: string; autor?: string | null; paginas?: number | null; tom: string; desenho: number }, id?: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const r = ESQUEMA.safeParse(d);
    if (!r.success) return { ok: false, mensagem: r.error.issues[0]?.message ?? "Confira o livro." };
    const dados = { ...r.data, autor: r.data.autor || null, paginas: r.data.paginas ?? null };
    if (id) {
      const l = await db.livro.findUnique({ where: { id }, select: { paginaAtual: true } });
      if (!l) return { ok: false, mensagem: "Esse livro não está mais aqui." };
      await db.livro.update({ where: { id }, data: { ...dados, paginaAtual: dados.paginas ? Math.min(l.paginaAtual, dados.paginas) : l.paginaAtual } });
      return pronto("Livro salvo.", id);
    }
    const l = await db.livro.create({ data: dados });
    return pronto("Está em Quero ler.", l.id);
  } catch (e) {
    return falha(e);
  }
}

export async function comecarLivro(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    if (await cheio()) return CHEIO;
    const l = await db.livro.findUnique({ where: { id } });
    if (!l) return { ok: false, mensagem: "Esse livro não está mais aqui." };
    if (l.estado === "LIDO") {
      // ler de novo: a leitura antiga continua na estante do ano dela
      const n = await db.livro.create({ data: { titulo: l.titulo, autor: l.autor, paginas: l.paginas, tom: l.tom, desenho: l.desenho, estado: "LENDO", comecouEm: agoraSP().iso } });
      return pronto("Boa releitura. A primeira continua na estante.", n.id);
    }
    await db.livro.update({ where: { id }, data: { estado: "LENDO", comecouEm: l.comecouEm ?? agoraSP().iso, terminouEm: null } });
    return pronto("Boa leitura.", id);
  } catch (e) {
    return falha(e);
  }
}

/** Página em que parou. A diferença conta como lida hoje (corrigir para trás também desconta). */
export async function irParaPagina(id: string, pagina: number): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    if (!Number.isInteger(pagina) || pagina < 0) return { ok: false, mensagem: "Escreva o número da página." };
    const l = await db.livro.findUnique({ where: { id } });
    if (!l || l.estado !== "LENDO") return { ok: false, mensagem: "Esse livro não está em Lendo agora." };
    if (l.paginas && pagina > l.paginas) return { ok: false, mensagem: `O livro tem ${l.paginas} páginas.` };
    const lidas = pagina - l.paginaAtual;
    if (!lidas) return { ok: true, mensagem: "Nada mudou." };
    const dia = agoraSP().iso;
    await db.$transaction(async (t) => {
      await t.livro.update({ where: { id }, data: { paginaAtual: pagina } });
      const ja = await t.leituraDia.findUnique({ where: { livroId_dia: { livroId: id, dia } } });
      const total = Math.max(0, (ja?.paginas ?? 0) + lidas);
      if (ja) await t.leituraDia.update({ where: { id: ja.id }, data: { paginas: total } });
      else if (total) await t.leituraDia.create({ data: { livroId: id, dia, paginas: total } });
    });
    let extra = "";
    const { habitoId } = await lerAjustesBiblioteca();
    if (lidas > 0 && habitoId) {
      const h = await db.habito.findUnique({ where: { id: habitoId } });
      if (h?.ativo) {
        const valor = (await db.marcacaoHabito.findUnique({ where: { habitoId_dia: { habitoId, dia } } }))?.valor ?? 0;
        // "por vezes" soma as páginas; os outros tipos ficam feitos
        const novo = h.tipo === "conta" ? valor + lidas : Math.max(valor, h.meta);
        if (novo !== valor) {
          await marcarHabito(habitoId, "valor", novo);
          extra = ` ${h.nome}: ${novo >= h.meta ? "feito" : `${novo} de ${h.meta}`}.`;
        }
      }
    }
    return pronto(`${lidas > 0 ? `${lidas} ${lidas === 1 ? "página lida" : "páginas lidas"}` : `Página ${pagina}`}.${extra}${l.paginas === pagina ? " Chegou ao fim: toque no livro e em Terminei." : ""}`, id);
  } catch (e) {
    return falha(e);
  }
}

export async function terminarLivro(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const l = await db.livro.findUnique({ where: { id } });
    if (!l) return { ok: false, mensagem: "Esse livro não está mais aqui." };
    await db.livro.update({ where: { id }, data: { estado: "LIDO", terminouEm: agoraSP().iso, comecouEm: l.comecouEm ?? agoraSP().iso, paginaAtual: l.paginas ?? l.paginaAtual } });
    return pronto("Lido. Está na estante deste ano.", id);
  } catch (e) {
    return falha(e);
  }
}

export async function pararLivro(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.livro.updateMany({ where: { id }, data: { estado: "PAREI" } });
    return pronto("Saiu de Lendo agora.", id);
  } catch (e) {
    return falha(e);
  }
}

export async function guardarFicou(id: string, texto: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.livro.updateMany({ where: { id }, data: { ficou: texto.trim().slice(0, 5000) || null } });
    return pronto("Guardado.", id);
  } catch (e) {
    return falha(e);
  }
}

/** Corrige quando começou e terminou (também serve para pôr na estante um livro lido antes). */
export async function datasLivro(id: string, comecouEm: string | null, terminouEm: string | null): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    const bom = (d: string | null) => d === null || (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= agoraSP().iso);
    if (!bom(comecouEm) || !bom(terminouEm)) return { ok: false, mensagem: "Use um dia que já passou." };
    if (comecouEm && terminouEm && terminouEm < comecouEm) return { ok: false, mensagem: "O fim precisa ser depois do começo." };
    if (!terminouEm && (await db.livro.count({ where: { id, estado: "LIDO" } }))) return { ok: false, mensagem: "Diga em que dia terminou." };
    await db.livro.updateMany({ where: { id }, data: { comecouEm, terminouEm } });
    return pronto("Datas salvas.", id);
  } catch (e) {
    return falha(e);
  }
}

export async function apagarLivro(id: string): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    await db.livro.deleteMany({ where: { id } });
    return pronto("Livro apagado.");
  } catch (e) {
    return falha(e);
  }
}

export async function salvarAjustesBiblioteca(d: { habitoId: string | null; metaAno: number | null }): Promise<Retorno> {
  try {
    await exigirDonaAcao();
    if (d.metaAno !== null && !(Number.isInteger(d.metaAno) && d.metaAno >= 1 && d.metaAno <= 999)) return { ok: false, mensagem: "Meta entre 1 e 999 livros." };
    if (d.habitoId && !(await db.habito.count({ where: { id: d.habitoId } }))) return { ok: false, mensagem: "Esse hábito não existe mais." };
    await gravarAjustesBiblioteca({ habitoId: d.habitoId, metaAno: d.metaAno });
    return pronto("Ajustes salvos.");
  } catch (e) {
    return falha(e);
  }
}
