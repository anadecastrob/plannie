import { notFound } from "next/navigation";

import { Imprimir } from "@/components/imprimir";
import { Papel } from "@/components/papel-contrato";
import { montarContrato, nomeDoArquivo } from "@/lib/contrato/modelo";
import { lerContrato } from "@/lib/contrato/preencher";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** O título da aba vira o nome sugerido do PDF. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const c = await db.contrato.findUnique({ where: { id: (await params).id }, select: { dados: true } });
  return { title: { absolute: c ? nomeDoArquivo(lerContrato(c.dados)).replace(/\.pdf$/, "") : "Contrato" } };
}

/** Versão para imprimir ou salvar em PDF (A4), sem o menu do painel. */
export default async function ContratoImpressao({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const c = await db.contrato.findUnique({ where: { id } });
  if (!c) notFound();
  const d = lerContrato(c.dados);
  return (
    <div className="pagina-contrato min-h-[100svh] bg-rebaixo py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-5 flex max-w-[210mm] items-center justify-between gap-3 px-4 print:hidden">
        <p className="text-[14px] text-tinta-3">Na janela de impressão, escolha “Salvar como PDF”.</p>
        <Imprimir />
      </div>
      <div className="mx-auto max-w-[210mm] bg-white px-[18mm] py-[16mm] shadow-[var(--sombra-alta)] print:max-w-none print:p-0 print:shadow-none">
        <Papel montado={montarContrato(d)} impressao />
      </div>
    </div>
  );
}
