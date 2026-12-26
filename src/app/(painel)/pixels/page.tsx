import { Biblioteca } from "@/components/planner/biblioteca";
import { Pixels } from "@/components/planner/pixels";
import { lerBiblioteca } from "@/lib/biblioteca";
import { db } from "@/lib/db";
import { exigirDona } from "@/lib/dona";
import { anoEmPixels } from "@/lib/pixels";
import { agoraSP } from "@/lib/planner-tipos";

export const metadata = { title: "Meu ano" };
export const dynamic = "force-dynamic";

/**
 * Meu ano: o Ano em pixels em cima e a Biblioteca embaixo, numa página só
 *. Só a dona. ?ano=2025 mostra outro ano nos pixels;
 * ?livros=ajustes abre os ajustes da Biblioteca.
 */
export default async function PaginaMeuAno({ searchParams }: { searchParams: Promise<{ ano?: string; livros?: string }> }) {
  await exigirDona();
  const sp = await searchParams;
  const hoje = agoraSP().iso;
  const atual = Number(hoje.slice(0, 4));
  const pedido = Number(sp.ano);
  const ano = Number.isInteger(pedido) && pedido >= 2000 && pedido <= atual ? pedido : atual;
  const [d, b, habitos] = await Promise.all([anoEmPixels(ano), lerBiblioteca(), db.habito.findMany({ where: { ativo: true }, orderBy: { ordem: "asc" }, select: { id: true, nome: true } })]);
  return (
    <>
      <Pixels key={ano} ano={ano} hoje={hoje} humor={d.humor} feitos={d.feitos} habitos={d.habitos} />
      <Biblioteca {...b} habitos={habitos} abrirAjustes={sp.livros === "ajustes"} secao />
    </>
  );
}
