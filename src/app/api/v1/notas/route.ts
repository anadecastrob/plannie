import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { IDS_AREA } from "@/lib/central-tipos";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const ESQUEMA = z
  .object({ titulo: z.string().trim().max(200).nullish(), texto: z.string().trim().max(20_000).nullish(), area: z.enum(IDS_AREA).nullish() })
  .refine((d) => d.titulo || d.texto, { error: "Mande titulo ou texto." });

/** Um agente cria nota, mas não lista nem abre: por isso não existe GET, e a resposta não repete o texto. */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, ESQUEMA);
  const n = await db.nota.create({ data: { titulo: d.titulo || null, texto: d.texto ?? "", area: d.area ?? null, criadoPor: quem.nome }, select: { id: true, criadoEm: true } });
  return ok({ nota: n }, 201);
});
