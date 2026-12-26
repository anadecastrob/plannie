"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { concluir } from "@/acoes/planner";
import { usePlanner } from "@/components/planner/interface";

/** Caixinha que conclui a tarefa na hora, com Desfazer no aviso. */
export function ConcluirTarefa({ id, titulo }: { id: string; titulo: string }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [feito, setFeito] = useState(false);
  const [, comecar] = useTransition();
  const marcar = (f: boolean) => {
    setFeito(f);
    comecar(async () => {
      const r = await concluir(id, f).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      if (!r.ok) setFeito(!f);
      toast(r.ok ? (f ? `Feito: ${titulo}` : `Reaberta: ${titulo}`) : r.mensagem, { erro: !r.ok, acao: r.ok && f ? { rotulo: "Desfazer", fazer: () => marcar(false) } : undefined });
      router.refresh();
    });
  };
  return (
    <button type="button" role="checkbox" aria-checked={feito} aria-label={`Concluir: ${titulo}`} className="pl-ck" style={{ marginTop: 1 }} onClick={() => marcar(!feito)}>
      {feito && <Check size={14} strokeWidth={3} />}
    </button>
  );
}
