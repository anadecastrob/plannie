import { conferirPagamento, marcaWebhookInfinitePay } from "@/lib/checkout";
import { iguais } from "@/lib/cripto";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Acha um campo em qualquer nível do aviso (o formato pode vir embrulhado, ex.: { data: {...} }). */
function campo(o: unknown, nomes: string[], fundo = 0): string | null {
  if (!o || typeof o !== "object" || fundo > 4) return null;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (nomes.includes(k) && (typeof v === "string" || typeof v === "number") && String(v)) return String(v);
  }
  for (const v of Object.values(o as Record<string, unknown>)) {
    const achado = campo(v, nomes, fundo + 1);
    if (achado) return achado;
  }
  return null;
}

/**
 * Aviso da InfinitePay (pago, cancelado...). Ele não vem assinado; a baixa só
 * acontece depois de perguntar à InfinitePay (payment_check), que confere o
 * pedido, o slug e o código da transação juntos: um aviso inventado não passa.
 * A marca ?t= na URL é uma trava a mais: se vier, tem que bater.
 */
export async function POST(req: Request) {
  const bruto = await req.text();
  let e: unknown = {};
  try {
    e = JSON.parse(bruto);
  } catch {
    e = Object.fromEntries(new URLSearchParams(bruto));
  }
  const token = campo(e, ["order_nsu", "orderNsu"]);
  const slug = campo(e, ["invoice_slug", "slug", "invoiceSlug"]);
  const nsu = campo(e, ["transaction_nsu", "transactionNsu", "nsu"]);
  const evento = campo(e, ["event", "type", "status"]);
  const marca = new URL(req.url).searchParams.get("t");
  const marcaOk = marca ? !!token && iguais(marca, await marcaWebhookInfinitePay(token)) : null;
  const log = (resultado: string) =>
    console.log(`[infinitepay] aviso ${evento ?? "-"} pedido=${token ?? "?"} slug=${slug ? "sim" : "não"} nsu=${nsu ? "sim" : "não"} marca=${marcaOk === null ? "ausente" : marcaOk ? "ok" : "errada"} campos=${Object.keys((e as object) ?? {}).join(",")} → ${resultado}`);

  if (marcaOk === false) {
    log("recusado (marca errada)");
    return Response.json({ ok: false }, { status: 400 });
  }
  if (!token) {
    log("sem pedido");
    return Response.json({ ok: false }, { status: 400 });
  }
  const c = await db.cobranca.findFirst({ where: { token, provedor: "infinitepay" }, select: { id: true } });
  if (!c) {
    log("pedido não é do painel");
    return Response.json({ ok: true });
  }
  if (!slug || !nsu) {
    log("sem slug/nsu: não dá para conferir");
    return Response.json({ ok: true });
  }
  const pago = await conferirPagamento(c.id, { slug, transactionNsu: nsu });
  log(pago ? "pago" : "ainda não pago");
  return Response.json({ ok: true });
}
