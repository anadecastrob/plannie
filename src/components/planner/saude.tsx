"use client";

import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import { ajustarAgua, apagarTreino, criarHabitoAgua, marcarTreino, registrarSaude, salvarRefeicao } from "@/acoes/saude";
import { usePlanner } from "@/components/planner/interface";
import { Janela } from "@/components/planner/janela";
import { DURACOES } from "@/components/planner/respirar";

type Retorno = { ok: boolean; mensagem: string };

function useAcao() {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const rodar = (f: () => Promise<Retorno>, depois?: () => void) =>
    comecar(async () => {
      const r = await f();
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        depois?.();
        router.refresh();
      }
    });
  return { pendente, rodar };
}

// --------------------------------------------------------------- copo de água

/** Copão de água (movimento 23): a água sobe até o nível; a onda para em "reduzir movimento". */
export function CopoAgua({ copos, meta, temHabito }: { copos: number; meta: number; temHabito: boolean }) {
  const { pendente, rodar } = useAcao();
  const [n, setN] = useState(copos);
  useEffect(() => setN(copos), [copos]);
  const uid = useId().replace(/:/g, "");
  if (!temHabito)
    return (
      <div>
        <p className="pl-vazio">A água daqui é o mesmo hábito do Hoje. Ainda não tem um hábito Água.</p>
        <button type="button" className="btn btn-acao" style={{ marginTop: 14 }} disabled={pendente} onClick={() => rodar(criarHabitoAgua)}>
          <Plus size={16} strokeWidth={2} /> Criar o hábito Água (8 copos)
        </button>
      </div>
    );
  const topo = 20;
  const fundo = 196;
  const total = Math.max(1, meta);
  const nivel = fundo - (fundo - topo - 14) * Math.min(1, n / total);
  const marcas = Array.from({ length: total - 1 }, (_, i) => fundo - (fundo - topo - 14) * ((i + 1) / total));
  const onda = "M-160 0 q20 -7 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 V200 H-160Z";
  const copo = `M22 ${topo} H138 L124 ${fundo} Q123 ${fundo + 8} 115 ${fundo + 8} H45 Q37 ${fundo + 8} 36 ${fundo}Z`;
  const mudar = (d: 1 | -1) => {
    setN((x) => Math.max(0, x + d));
    rodar(() => ajustarAgua(d));
  };
  return (
    <div className="pl-copao">
      <svg viewBox="0 0 160 210" width="132" height="174" role="img" aria-label={`${n} de ${total} copos de água`}>
        <defs>
          <clipPath id={`${uid}-copo`}>
            <path d={copo} />
          </clipPath>
        </defs>
        <path d={copo} fill="var(--ceu-bg)" />
        <g clipPath={`url(#${uid}-copo)`}>
          <g className="pl-agua-sobe" style={{ transform: `translateY(${nivel}px)` }}>
            <g className="pl-agua-onda">
              <path d={onda} fill="var(--ceu-bar)" opacity=".45" transform="translate(0 -4)" />
              <path d={onda} fill="var(--ceu-bar)" transform="translate(20 0)" />
            </g>
            <circle cx="62" cy="40" r="3" fill="#fff" opacity=".6" />
            <circle cx="96" cy="70" r="2.2" fill="#fff" opacity=".5" />
            <circle cx="78" cy="110" r="2.6" fill="#fff" opacity=".45" />
          </g>
        </g>
        {marcas.map((y) => (
          <line key={y} x1={128 - (y - topo) * 0.08} y1={y} x2={136 - (y - topo) * 0.08} y2={y} stroke="var(--ceu-ink)" strokeOpacity=".35" strokeWidth="1.5" />
        ))}
        <path d={copo} fill="none" stroke="var(--ceu-ink)" strokeOpacity=".5" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={`M32 ${topo + 10} L44 ${fundo - 10}`} stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <div>
        <div className="pl-serif" style={{ fontSize: 44, lineHeight: 1 }}>
          {n}
          <small className="pl-muted" style={{ fontFamily: "var(--font-sans)", fontSize: 15 }}>
            {" "}
            de {total} copos
          </small>
        </div>
        <p className="pl-muted" style={{ fontSize: 13, margin: "8px 0 14px" }}>
          {n >= total ? "Meta do dia cumprida." : `Faltam ${total - n}.`}
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="pl-icob2" style={{ width: 40, height: 40 }} aria-label="Tirar um copo" disabled={pendente || n <= 0} onClick={() => mudar(-1)}>
            <Minus size={16} strokeWidth={2} />
          </button>
          <button type="button" className="btn btn-acao" disabled={pendente} onClick={() => mudar(1)}>
            <Plus size={16} strokeWidth={2} />1 copo
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------- treino

export function TreinoHoje({ itens, hoje }: { itens: { id: string; titulo: string; minutos: number; feito: boolean }[]; hoje: string }) {
  const { pendente, rodar } = useAcao();
  const [novo, setNovo] = useState("");
  const [min, setMin] = useState("");
  return (
    <div>
      {itens.length === 0 && <p className="pl-vazio">Nada marcado para hoje. Que tal uma caminhada leve?</p>}
      {itens.map((t) => (
        <div key={t.id} className={`pl-row ${t.feito ? "pl-done" : ""}`}>
          <button type="button" className="pl-ck" role="checkbox" aria-checked={t.feito} aria-label={`${t.titulo}: ${t.feito ? "feito" : "fazer"}`} disabled={pendente} onClick={() => rodar(() => marcarTreino(t.id, !t.feito))}>
            {t.feito && <Check strokeWidth={3} color="#fff" />}
          </button>
          <span className="pl-t" style={{ flex: 1, minWidth: 0 }}>
            {t.titulo}
          </span>
          <span className="pl-r">
            {t.minutos > 0 && <span className="pl-mono pl-muted" style={{ fontSize: 12.5 }}>{t.minutos} min</span>}
            <button type="button" className="pl-go" aria-label={`Tirar ${t.titulo}`} onClick={() => rodar(() => apagarTreino(t.id))}>
              <Trash2 size={14} strokeWidth={1.8} />
            </button>
          </span>
        </div>
      ))}
      <form
        className="pl-add-linha"
        onSubmit={(e) => {
          e.preventDefault();
          if (!novo.trim()) return;
          rodar(() => registrarSaude({ tipo: "treino", dia: hoje, titulo: novo, minutos: Number(min) || 0, feito: false }), () => (setNovo(""), setMin("")));
        }}
      >
        <input className="pl-inp" value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Adicionar ao treino" aria-label="O que entra no treino de hoje" maxLength={80} />
        <input className="pl-inp pl-mono" style={{ width: 76 }} value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="min" aria-label="Minutos" inputMode="numeric" />
        <button type="submit" className="pl-icob2" aria-label="Adicionar" disabled={pendente || !novo.trim()}>
          <Plus size={16} strokeWidth={2} />
        </button>
      </form>
    </div>
  );
}

// ----------------------------------------------------------------- respirar

const PETALAS = [["ceu", 0, 0], ["lavanda", 0, -30], ["broto", 26, -15], ["ceu", 26, 15], ["lavanda", 0, 30], ["broto", -26, 15], ["ceu", -26, -15]] as const;

/** v6: a flor de 7 círculos é o próprio botão Começar; 1, 3, 5 ou 10 min embaixo. */
export function CartaoRespirar() {
  const { abrir } = usePlanner();
  const [min, setMin] = useState(1);
  return (
    <>
      <button type="button" className="pl-rsp-flor" aria-label={`Começar a respirar por ${min} ${min === 1 ? "minuto" : "minutos"}`} onClick={() => abrir("respirar", { minutos: min })}>
        <svg viewBox="0 0 200 200" aria-hidden>
          {PETALAS.map(([c, x, y], i) => (
            <circle key={i} cx={100 + x} cy={100 + y} r="46" style={{ fill: `var(--${c}-bar)`, stroke: `var(--${c}-bar)` }} />
          ))}
        </svg>
        <span>Começar</span>
      </button>
      <div className="pl-rsp-t" role="radiogroup" aria-label="Duração">
        {DURACOES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={min === m} onClick={() => setMin(m)}>
            {m} min
          </button>
        ))}
      </div>
      <p className="pl-muted" style={{ fontSize: 12.5, marginTop: 12, textAlign: "center" }}>
        Também aparece quando uma sessão de foco termina.
      </p>
    </>
  );
}

// ---------------------------------------------------------------- refeições

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

function Prato({ dia, qual, texto, hoje, rotulo }: { dia: string; qual: "almoco" | "jantar"; texto: string; hoje: boolean; rotulo: string }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [v, setV] = useState(texto);
  useEffect(() => setV(texto), [texto]);
  async function salvar() {
    if (v.trim() === texto.trim()) return;
    const r = await salvarRefeicao(dia, qual, v);
    if (!r.ok) toast(r.mensagem, { erro: true });
    router.refresh();
  }
  return (
    <input
      className={`pl-prato ${hoje ? "hoje" : ""}`}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={salvar}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      placeholder="—"
      title={v || undefined}
      aria-label={rotulo}
      maxLength={80}
    />
  );
}

export function Refeicoes({ semana, hoje }: { semana: { dia: string; almoco: string; jantar: string }[]; hoje: string }) {
  return (
    <div className="pl-refeicoes">
      <div className="pl-label" />
      {DIAS.map((d, i) => (
        <div key={d} className="pl-label" style={{ padding: "4px 2px", color: semana[i]?.dia === hoje ? "var(--accent)" : undefined }}>
          {d}
        </div>
      ))}
      {(["almoco", "jantar"] as const).map((q) => (
        <div key={q} style={{ display: "contents" }}>
          <div className="pl-label" style={{ paddingTop: 12 }}>
            {q === "almoco" ? "Almoço" : "Jantar"}
          </div>
          {semana.map((s, i) => (
            <Prato key={s.dia} dia={s.dia} qual={q} texto={s[q]} hoje={s.dia === hoje} rotulo={`${q === "almoco" ? "Almoço" : "Jantar"} de ${DIAS[i]}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- registrar

export function BotaoRegistrar({ hoje, passos, sono }: { hoje: string; passos: number; sono: number | null }) {
  const [aberta, setAberta] = useState(false);
  const { pendente, rodar } = useAcao();
  const [tipo, setTipo] = useState<"passos" | "sono" | "treino">("passos");
  const [dia, setDia] = useState(hoje);
  const [p, setP] = useState(passos ? String(passos) : "");
  const [h, setH] = useState(sono ? String(Math.floor(sono)) : "");
  const [m, setM] = useState(sono ? String(Math.round((sono % 1) * 60)) : "");
  const [titulo, setTitulo] = useState("");
  const [min, setMin] = useState("");
  function salvar(sair: () => void) {
    const f =
      tipo === "passos"
        ? () => registrarSaude({ tipo, dia, passos: Number(p) || 0 })
        : tipo === "sono"
          ? () => registrarSaude({ tipo, dia, horas: (Number(h) || 0) + (Number(m) || 0) / 60 })
          : () => registrarSaude({ tipo, dia, titulo, minutos: Number(min) || 0, feito: true });
    rodar(f, sair);
  }
  return (
    <>
      <button type="button" className="btn btn-acao" onClick={() => setAberta(true)}>
        <Plus size={16} strokeWidth={2} />
        Registrar
      </button>
      {aberta && (
        <Janela
          titulo="Registrar"
          sub="Passos, sono ou um treino que já foi."
          fechar={() => setAberta(false)}
          largura={520}
          rodape={(sair) => (
            <>
              <button type="button" className="btn btn-linha" onClick={sair}>
                Cancelar
              </button>
              <button type="button" className="btn btn-acao" disabled={pendente || (tipo === "treino" && !titulo.trim())} onClick={() => salvar(sair)}>
                Salvar
              </button>
            </>
          )}
        >
          <div className="pl-fld">
            <span className="pl-label">O quê</span>
            <div className="pl-seg" role="radiogroup" aria-label="O que registrar">
              {(
                [
                  ["passos", "Passos"],
                  ["sono", "Sono"],
                  ["treino", "Treino"],
                ] as const
              ).map(([id, nome]) => (
                <button key={id} type="button" role="radio" aria-checked={tipo === id} onClick={() => setTipo(id)}>
                  {nome}
                </button>
              ))}
            </div>
          </div>
          <label className="pl-fld">
            <span className="pl-label">{tipo === "sono" ? "Noite que terminou em" : "Dia"}</span>
            <input type="date" className="pl-inp pl-mono" value={dia} max={hoje} onChange={(e) => setDia(e.target.value || hoje)} />
          </label>
          {tipo === "passos" && (
            <label className="pl-fld">
              <span className="pl-label">Passos no dia</span>
              <input className="pl-inp pl-mono" inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6240" autoFocus />
            </label>
          )}
          {tipo === "sono" && (
            <div className="pl-fld">
              <span className="pl-label">Quanto dormiu</span>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input className="pl-inp pl-mono" style={{ width: 80 }} inputMode="numeric" value={h} onChange={(e) => setH(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="7" aria-label="Horas" autoFocus />
                <span className="pl-muted">h</span>
                <input className="pl-inp pl-mono" style={{ width: 80 }} inputMode="numeric" value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="30" aria-label="Minutos" />
                <span className="pl-muted">min</span>
              </div>
            </div>
          )}
          {tipo === "treino" && (
            <div className="pl-fld">
              <span className="pl-label">O que fez</span>
              <div style={{ display: "flex", gap: 8 }}>
                <input className="pl-inp" style={{ flex: 1 }} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Caminhada leve" maxLength={80} autoFocus />
                <input className="pl-inp pl-mono" style={{ width: 90 }} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="min" aria-label="Minutos" />
              </div>
            </div>
          )}
        </Janela>
      )}
    </>
  );
}
