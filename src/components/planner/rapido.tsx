"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { salvarRapido } from "@/acoes/planner";
import { interpretar, PRIVADOS_RAPIDO, TIPOS_FRASE, type TipoFrase } from "@/lib/frase";
import { agoraSP } from "@/lib/planner-tipos";

const COR_TOKEN = { tipo: "pl-tok-tipo", data: "pl-tok-data", hora: "pl-tok-hora", area: "pl-tok-area", valor: "pl-tok-valor" } as const;

/**
 * Adicionar rápido (N): uma frase vira tarefa, bloco do dia, nota, conta
 * pessoal ou hábito. Mostra o que entendeu enquanto digita e só salva com
 * Enter ou no botão.
 */
export function Rapido({ fechar, toast, dona = false }: { fechar: () => void; toast: (t: string, op?: { erro?: boolean }) => void; dona?: boolean }) {
  const [texto, setTexto] = useState("");
  const [forcar, setForcar] = useState<TipoFrase | null>(null);
  const [pendente, comecar] = useTransition();
  const router = useRouter();
  const hoje = useMemo(() => agoraSP().iso, []);
  // rodada 2: outra conta só cria tarefa e bloco do dia (nota, hábito e conta são da dona)
  const f = useMemo(() => interpretar(texto, hoje, forcar, dona), [texto, hoje, forcar, dona]);
  const tipos = dona ? TIPOS_FRASE : TIPOS_FRASE.filter((t) => !PRIVADOS_RAPIDO.includes(t.id));
  const pronto = texto.trim().length > 0 && f.titulo.length > 0;

  function salvar() {
    if (!pronto || pendente) return;
    comecar(async () => {
      // outra conta manda o tipo já resolvido (tarefa ou bloco), para o servidor não ler "nota:" como nota
      const r = await salvarRapido(texto, dona ? forcar : f.tipo).catch(() => ({ ok: false, mensagem: "Não consegui salvar. Tente de novo." }));
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  }

  return (
    <div className="pl-pal" role="dialog" aria-modal="true" aria-label="Adicionar rápido">
      <div className="pl-pal-in">
        <Plus className="pl-ico" strokeWidth={1.8} style={{ color: "var(--accent)" }} aria-hidden />
        <input
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              salvar();
            }
          }}
          placeholder="Pagar a luz amanhã R$ 180 #pessoal"
          aria-label="O que adicionar"
          aria-describedby="pl-entendi"
        />
      </div>
      <div className="pl-entendi" id="pl-entendi" aria-live="polite">
        {pronto ? (
          <>
            <span>Entendi:</span>
            {f.tokens.map((t, i) => (
              <span key={i} className={`pl-tok ${COR_TOKEN[t.tipo]}`}>
                {t.texto}
              </span>
            ))}
            <span className="text-ink">“{f.titulo}”</span>
          </>
        ) : (
          <span>Escreva uma frase. Data (amanhã, sexta, 23/12), hora (14h às 15h), #pessoal ou #empresa (o slug da área) e valor (R$ 180) são entendidos sozinhos.</span>
        )}
      </div>
      <div className="pl-pal-f">
        <div className="pl-seg" role="radiogroup" aria-label="Tipo">
          {tipos.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={f.tipo === t.id} onClick={() => setForcar(forcar === t.id ? null : t.id)}>
              {t.nome}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-acao" onClick={salvar} disabled={!pronto || pendente}>
          {pendente ? "Salvando…" : "Salvar"} <span className="pl-kbd">Enter</span>
        </button>
      </div>
    </div>
  );
}
