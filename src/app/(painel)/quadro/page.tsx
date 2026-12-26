import { Lock } from "lucide-react";

import { TopoPagina } from "@/components/planner/blocos";
import { Quadro } from "@/components/planner/quadro";
import { ehDona, exigirDona } from "@/lib/dona";
import { carregarQuadro } from "@/lib/quadro";

/** O título só aparece para a dona: para outras contas a página é "não encontrada". */
export async function generateMetadata() {
  return (await ehDona()) ? { title: "Quadro de visão" } : {};
}
export const dynamic = "force-dynamic";

/** Quadro de visão: só da dona. Fora da API, da busca e de qualquer exportação. */
export default async function PaginaQuadro() {
  await exigirDona();
  const itens = await carregarQuadro();
  return (
    <>
      <TopoPagina titulo="Quadro de visão" sub="Imagens e frases para lembrar para onde você vai" />
      <div className="pl-privado pl-entra" style={{ ["--i" as string]: 0 }}>
        <Lock size={15} strokeWidth={1.8} aria-hidden />
        <span>
          <b>Só você vê.</b> As imagens ficam na sua conta e os agentes não têm acesso.
        </span>
      </div>
      <Quadro inicial={itens} />
    </>
  );
}
