import { EditorContrato } from "@/components/editor-contrato";
import { Cabecalho } from "@/components/ui";
import { contratoNovo } from "@/lib/contrato/preencher";
import { db } from "@/lib/db";

export const metadata = { title: "Novo contrato" };

export default async function NovoContrato({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { cliente } = await searchParams;
  const [n, clientes] = await Promise.all([contratoNovo(cliente), db.cliente.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } })]);
  return (
    <>
      <Cabecalho voltar={{ href: "/contratos", texto: "Contratos" }} titulo="Novo contrato" sub="Clique num trecho destacado do texto para ir ao campo." />
      <EditorContrato id={null} inicial={n.dados} titulo={n.titulo} clienteId={n.clienteId} clientes={clientes} />
    </>
  );
}
