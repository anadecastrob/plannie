"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { marcarPagoPessoal } from "@/acoes/central";
import { usePlanner } from "@/components/planner/interface";

/** Marca a conta pessoal como paga, com Desfazer. */
export function PagarConta({ id, nome }: { id: string; nome: string }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pago, setPago] = useState(false);
  const [, comecar] = useTransition();
  const marcar = (p: boolean) => {
    setPago(p);
    comecar(async () => {
      const r = (await marcarPagoPessoal(id, p).catch(() => null)) ?? { ok: false, mensagem: "Sem conexão. Tente de novo." };
      if (!r.ok) setPago(!p);
      toast(r.ok ? (p ? `Paga: ${nome}` : `Voltou a pendente: ${nome}`) : (r.mensagem ?? ""), { erro: !r.ok, acao: r.ok && p ? { rotulo: "Desfazer", fazer: () => marcar(false) } : undefined });
      router.refresh();
    });
  };
  return (
    <button type="button" role="checkbox" aria-checked={pago} aria-label={`Marcar ${nome} como paga`} className="pl-ck" onClick={() => marcar(!pago)}>
      {pago && <Check size={14} strokeWidth={3} />}
    </button>
  );
}
