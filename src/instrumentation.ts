/**
 * Na partida do servidor (Node), liga o relógio das rotinas: a cada minuto
 * chama /api/rotinas no próprio servidor, com um token que só existe
 * neste processo. Substitui o pg_cron do painel original.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.ROTINAS === "0") return;
  const g = globalThis as unknown as { __relogio?: NodeJS.Timeout };
  if (g.__relogio) return;
  process.env.ROTINAS_TOKEN = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  const porta = process.env.PORT || "3000";
  const bater = () =>
    fetch(`http://127.0.0.1:${porta}/api/rotinas`, { method: "POST", headers: { "x-rotinas": process.env.ROTINAS_TOKEN! }, signal: AbortSignal.timeout(170_000) })
      .then(async (r) => {
        if (!r.ok) console.error("[rotinas] HTTP", r.status);
      })
      .catch((e) => console.error("[rotinas]", e instanceof Error ? e.message : e));
  setTimeout(bater, 20_000);
  g.__relogio = setInterval(bater, 60_000);
}
