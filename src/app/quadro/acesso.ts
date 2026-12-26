import "server-only";

import { ehDona } from "@/lib/dona";

/**
 * Porta das rotas do Quadro: chave de API (de qualquer pacote) leva 403, e só
 * a sessão da dona passa. Envio só da mesma origem.
 */
export async function barrarQuadro(req: Request, envio = false): Promise<Response | null> {
  const h = req.headers;
  if (h.get("authorization") || h.get("x-api-key")) return new Response("As rotas do Quadro não aceitam chaves de API.", { status: 403 });
  if (envio) {
    const origem = h.get("origin");
    const host = h.get("x-forwarded-host") ?? h.get("host");
    let daApp = "";
    try {
      daApp = process.env.APP_URL ? new URL(process.env.APP_URL).host : "";
    } catch {
      /* APP_URL inválida: vale só o host do pedido */
    }
    let de = "";
    try {
      de = origem ? new URL(origem).host : "";
    } catch {
      /* origem malformada */
    }
    // o mesmo critério das ações do Next: a origem precisa ser o próprio painel
    if (!de || (de !== host && de !== daApp)) return new Response("Origem não aceita.", { status: 403 });
  }
  if (!(await ehDona())) return new Response("Só a dona do painel vê o Quadro.", { status: 403 });
  return null;
}
