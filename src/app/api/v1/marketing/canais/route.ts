import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { coletarCanal, ESQUEMA_CANAL } from "@/lib/marketing";
import { tipoCanal } from "@/lib/marketing-tipos";

export const dynamic = "force-dynamic";


export const POST = rota(async (req) => {
  const d = await corpo(req, ESQUEMA_CANAL);
  if (d.marca === "CLIENTE") {
    if (!d.clienteId || !(await db.cliente.findUnique({ where: { id: d.clienteId }, select: { id: true } }))) throw new ErroApi(400, "cliente_invalido", "marca CLIENTE precisa de um clienteId existente.");
  }
  const canal = await db.canal.create({ data: { ...d, clienteId: d.marca === "CLIENTE" ? d.clienteId : null } });
  if (tipoCanal(canal.tipo).coleta) void coletarCanal(canal.id);
  return ok({ canal, automatico: !!tipoCanal(canal.tipo).coleta }, 201);
});
