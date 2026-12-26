"use client";

import { Check, MoonStar } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import { dadosFecharDia, fecharDia } from "@/acoes/planner";
import { useMenosMovimento } from "@/components/planner/ganchos";
import { Paisagem } from "@/components/planner/paisagem";
import { agoraSP } from "@/lib/planner-tipos";

type Dados = Awaited<ReturnType<typeof dadosFecharDia>>;

/** Fechar o dia (⇧⌘D): o que foi feito, o que passa para amanhã e as 3 de amanhã. Nada salva antes do botão. */
export function FecharDia({ fechar, toast }: { fechar: () => void; toast: (t: string, op?: { erro?: boolean }) => void }) {
  const [d, setD] = useState<Dados | null>(null);
  const [passar, setPassar] = useState<Set<string>>(new Set());
  const [tres, setTres] = useState<string[]>([]);
  const [pendente, comecar] = useTransition();
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const parado = useMenosMovimento();

  useEffect(() => {
    dadosFecharDia()
      .then((r) => {
        setD(r);
        setPassar(new Set(r.pendentesHoje.map((p) => p.id)));
        setTres(r.candidatasAmanha.filter((c) => c.jaAmanha).map((c) => c.id).slice(0, 3));
      })
      .catch(() => toast("Não consegui abrir o fechamento do dia.", { erro: true }));
  }, [toast]);

  function alternarPassar(id: string) {
    setPassar((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  function alternarTres(id: string) {
    setTres((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length >= 3 ? t : [...t, id]));
  }
  function confirmar() {
    comecar(async () => {
      const r = await fecharDia({ passar: [...passar], tresDeAmanha: tres });
      toast(r.mensagem, { erro: !r.ok });
      if (!r.ok) return;
      try {
        localStorage.setItem("planner:diaFechado", agoraSP().iso);
      } catch {
        /* sem armazenamento */
      }
      window.dispatchEvent(new Event("planner:noite"));
      fechar();
      router.refresh();
    });
  }

  return (
    <div className="pl-sheet" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
      <div className="pl-land-s">
        <Paisagem fase="noite" hora={21} uid={`${uid}-n`} parado={parado} />
        <div style={{ position: "absolute", left: 28, bottom: 20, color: "#fff" }}>
          <div className="pl-label" style={{ color: "rgba(255,255,255,.85)" }}>
            Fechar o dia
          </div>
          <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 40, lineHeight: 1 }}>
            Bom trabalho hoje.
          </div>
        </div>
      </div>
      {!d ? (
        <p className="pl-vazio" style={{ padding: 28 }}>
          Juntando o seu dia…
        </p>
      ) : (
        <div className="pl-bd">
          <div>
            <div className="pl-label">Feito hoje · {d.feitas.length}</div>
            {d.feitas.length === 0 ? (
              <p className="pl-vazio mt-2">Nenhuma tarefa sua marcada como feita hoje.</p>
            ) : (
              d.feitas.slice(0, 8).map((t) => (
                <div key={t.id} className="pl-row pl-done" style={{ padding: "8px 0" }}>
                  <span className="pl-ck on" aria-hidden>
                    <Check strokeWidth={3} />
                  </span>
                  <span className="pl-t">{t.titulo}</span>
                </div>
              ))
            )}
            <div className="pl-label" style={{ marginTop: 18 }}>
              Passar para amanhã
            </div>
            {d.pendentesHoje.length === 0 ? (
              <p className="pl-vazio mt-2">Nada pendente para hoje.</p>
            ) : (
              d.pendentesHoje.map((t) => (
                <div key={t.id} className="pl-row" style={{ padding: "8px 0" }}>
                  <span className="pl-t" style={{ fontSize: 14 }} id={`${uid}-p-${t.id}`}>
                    {t.titulo}
                  </span>
                  <span className="pl-r">
                    <button type="button" role="switch" aria-checked={passar.has(t.id)} aria-labelledby={`${uid}-p-${t.id}`} className="pl-swi" onClick={() => alternarPassar(t.id)} />
                  </span>
                </div>
              ))
            )}
          </div>
          <div>
            <div className="pl-label">As 3 de amanhã · {tres.length} de 3</div>
            <p className="pl-muted mt-1.5 text-[12.5px]">Escolha até três. Elas abrem o Hoje de amanhã.</p>
            <div className="mt-2 max-h-[260px] overflow-y-auto pr-1">
              {d.candidatasAmanha.length === 0 ? (
                <p className="pl-vazio">Nenhuma tarefa aberta com você.</p>
              ) : (
                d.candidatasAmanha.map((t) => {
                  const pos = tres.indexOf(t.id);
                  return (
                    <div key={t.id} className="pl-row" style={{ padding: "7px 0" }}>
                      <button type="button" role="checkbox" aria-checked={pos >= 0} aria-label={`Escolher para amanhã: ${t.titulo}`} className="pl-ck" onClick={() => alternarTres(t.id)} disabled={pos < 0 && tres.length >= 3}>
                        {pos >= 0 && <span className="pl-mono text-[11px] font-bold">{pos + 1}</span>}
                      </button>
                      <span className="pl-t" style={{ fontSize: 14 }}>
                        {t.titulo}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <p className="pl-muted mt-3 text-[12.5px]">Humor e “uma coisa boa” entram quando o Diário for ligado.</p>
            <button type="button" className="btn btn-acao" style={{ marginTop: 16, width: "100%" }} onClick={confirmar} disabled={pendente}>
              <MoonStar className="pl-ico" strokeWidth={1.8} />
              {pendente ? "Fechando…" : "Fechar e ver a noite"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
