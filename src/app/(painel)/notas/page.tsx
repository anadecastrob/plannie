import { Notas } from "@/components/planner/notas";
import { exigirDona } from "@/lib/dona";
import { lerNotas } from "@/lib/notas";
import { agoraSP } from "@/lib/planner-tipos";

export const metadata = { title: "Notas" };
export const dynamic = "force-dynamic";

/** Notas: só a dona lê. ?n=<id> abre uma nota, ?nova=1 começa outra. */
export default async function PaginaNotas({ searchParams }: { searchParams: Promise<{ n?: string; nova?: string }> }) {
  await exigirDona();
  const sp = await searchParams;
  return <Notas notas={await lerNotas()} abrir={typeof sp.n === "string" ? sp.n : null} nova={sp.nova === "1"} hoje={agoraSP().iso} />;
}
