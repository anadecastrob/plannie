import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (_req, _q, { id }) => {
  const c = await db.cliente.findUnique({
    where: { id },
    include: { projetos: true, mensalidades: true, faturas: { orderBy: { vencimento: "desc" }, take: 60 }, notas: { orderBy: { criadoEm: "desc" }, take: 30 }, contratos: { select: { id: true, titulo: true, atualizadoEm: true } } },
  });
  if (!c) throw new ErroApi(404, "nao_encontrado", "Cliente não encontrado.");
  return ok({ cliente: c });
});

/** Anota algo na linha do tempo do cliente. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ nota: z.string().trim().min(1).max(4000) }));
  if (!(await db.cliente.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Cliente não encontrado.");
  const n = await db.notaCliente.create({ data: { clienteId: id, texto: quem.tipo === "chave" ? `${d.nota}\n— ${quem.nome}` : d.nota } });
  return ok({ nota: n }, 201);
});
