import { notFound } from "next/navigation";

import { apagarContrato } from "@/acoes/studio";
import { Confirmar } from "@/components/cliente";
import { EditorContrato } from "@/components/editor-contrato";
import { Cabecalho } from "@/components/ui";
import { lerContrato } from "@/lib/contrato/preencher";
import { db } from "@/lib/db";

export const metadata = { title: "Contrato" };

export default async function Contrato({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c, clientes] = await Promise.all([db.contrato.findUnique({ where: { id } }), db.cliente.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } })]);
  if (!c) notFound();
  return (
    <>
      <Cabecalho
        voltar={{ href: "/contratos", texto: "Contratos" }}
        titulo={c.titulo}
        sub="Modelo de referência. Para casos específicos, consulte um advogado."
        acoes={
          <form action={apagarContrato.bind(null, c.id)}>
            <Confirmar className="btn btn-fantasma btn-sm text-tinta-3" texto="Apagar este contrato?">
              Apagar
            </Confirmar>
          </form>
        }
      />
      <EditorContrato id={c.id} inicial={lerContrato(c.dados)} titulo={c.titulo} clienteId={c.clienteId} clientes={clientes} />
    </>
  );
}
