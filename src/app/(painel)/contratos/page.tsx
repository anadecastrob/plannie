import Link from "next/link";

import { Icone } from "@/components/icones";
import { Cabecalho, quando, Vazio } from "@/components/ui";
import { progresso } from "@/lib/contrato/modelo";
import { lerContrato } from "@/lib/contrato/preencher";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";

export const metadata = { title: "Contratos" };

export default async function Contratos() {
  const lista = await db.contrato.findMany({ orderBy: { atualizadoEm: "desc" }, include: { cliente: { select: { id: true, nome: true } } } });
  return (
    <>
      <Cabecalho
        sobre="Studio"
        titulo="Contratos"
        sub="Contrato de prestação de serviço que se preenche enquanto você digita, com os seus dados e os do cliente. O PDF sai pela impressão do navegador."
        acoes={
          <Link href="/contratos/novo" className="btn btn-acao">
            <Icone nome="mais" /> Novo contrato
          </Link>
        }
      />
      {lista.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {lista.map((c) => {
            const d = lerContrato(c.dados);
            const p = progresso(d);
            return (
              <li key={c.id}>
                <Link href={`/contratos/${c.id}`} className="flex flex-wrap items-center gap-4 px-5 py-4 hover:bg-rebaixo/50">
                  <span className="icone-chip icone-chip-sm">
                    <Icone nome="contratos" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{c.titulo}</span>
                    <span className="block truncate text-[13px] text-tinta-3">{[c.cliente?.nome, d.tipo_projeto, d.valor_total_centavos && brl(d.valor_total_centavos), `editado ${quando(c.atualizadoEm)}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`selo ${p.completo ? "selo-ok" : "selo-alerta"}`}>{p.completo ? "Completo" : `faltam ${p.faltam}`}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="contratos" titulo="Nenhum contrato" texto="Crie o primeiro. Dica: preencha antes os Dados do studio, que entram como CONTRATADO." acao={<Link href="/contratos/novo" className="btn btn-acao">Novo contrato</Link>} />
      )}
    </>
  );
}
