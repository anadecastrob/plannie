"use client";

import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { concluir } from "@/acoes/planner";
import { usePlanner } from "@/components/planner/interface";

/** "Feito" do Precisa de mim: fecha a demanda e avisa no toast, com Desfazer. */
export function BotaoFeito({ id, titulo }: { id: string; titulo: string }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const fazer = (feito: boolean) =>
    comecar(async () => {
      const r = await concluir(id, feito);
      toast(r.ok ? (feito ? `Feito: ${titulo}. Quem pediu continua.` : `Reaberta: ${titulo}`) : r.mensagem, {
        erro: !r.ok,
        acao: r.ok && feito ? { rotulo: "Desfazer", fazer: () => fazer(false) } : undefined,
      });
      router.refresh();
    });
  return (
    <button type="button" className="btn btn-linha btn-sm" onClick={() => fazer(true)} disabled={pendente} aria-label={`Feito: ${titulo}`}>
      <Check size={15} strokeWidth={2} /> {pendente ? "…" : "Feito"}
    </button>
  );
}

/** Abre o Adicionar rápido (o mesmo da tecla N). */
export function BotaoTarefa() {
  const { abrir } = usePlanner();
  return (
    <button type="button" className="btn btn-acao" onClick={() => abrir("rapido")}>
      <Plus size={16} strokeWidth={2} /> Tarefa
    </button>
  );
}
