"use client";

import { useState, useTransition } from "react";

import type { Resultado } from "@/components/cliente";

/** Botão que roda uma ação e mostra o resultado ao lado (testar site, gerar link). */
export function BotaoAcao({ acao, children, className = "btn btn-linha btn-sm", copiarDe }: { acao: () => Promise<Resultado>; children: React.ReactNode; className?: string; copiarDe?: string }) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resultado>(null);
  const link = copiarDe && typeof r?.dados?.[copiarDe] === "string" ? (r.dados[copiarDe] as string) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={className}
        disabled={pendente}
        aria-busy={pendente}
        onClick={() =>
          iniciar(async () => {
            const res = await acao();
            setR(res);
            if (copiarDe && typeof res?.dados?.[copiarDe] === "string") navigator.clipboard?.writeText(res.dados[copiarDe] as string).catch(() => null);
          })
        }
      >
        {pendente ? "Aguarde…" : children}
      </button>
      {r?.mensagem && (
        <span role={r.ok ? "status" : "alert"} className={`entra text-[13px] ${r.ok ? "text-ok" : "text-erro"}`}>
          {r.mensagem}
          {link ? " Copiado." : ""}
        </span>
      )}
    </span>
  );
}
