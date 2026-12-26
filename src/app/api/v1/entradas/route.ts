import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { criarEntrada, entradaParaApi, ESQUEMA_ENTRADA, SEM_ARQUIVO } from "@/lib/central";
import { IDS_SITUACAO } from "@/lib/central-tipos";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Entrada da central: o que a dona subiu. ?situacao=NOVA para a triagem. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const situacao = u.get("situacao");
  if (situacao && !IDS_SITUACAO.includes(situacao as never))
    throw new ErroApi(400, "situacao_invalida", `situacao: ${IDS_SITUACAO.join(" | ")}.`);
  const entradas = await db.entrada.findMany({
    where: situacao ? { situacao } : {},
    orderBy: { criadoEm: "desc" },
    take: Math.min(Number(u.get("limite")) || 50, 200),
    select: SEM_ARQUIVO,
  });
  return ok({ entradas: entradas.map(entradaParaApi) });
});

/** Cria um item. multipart (texto, area, arquivo) ou JSON ({ texto, area }). */
export const POST = rota(async (req, quem) => {
  let d: { texto?: string | null; area?: string | null; arquivo?: File | null };
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const f = await req.formData().catch(() => {
      throw new ErroApi(400, "form_invalido", "Não consegui ler o formulário (máximo 15 MB).");
    });
    const arq = f.get("arquivo");
    d = { texto: String(f.get("texto") ?? ""), area: String(f.get("area") ?? "") || null, arquivo: arq instanceof File ? arq : null };
  } else d = await corpo(req, ESQUEMA_ENTRADA);
  const entrada = await criarEntrada(d, quem.nome);
  return ok({ entrada: entradaParaApi(entrada) }, 201);
});
