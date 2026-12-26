"use client";

import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { marcarHumor } from "@/acoes/pixels";
import { usePlanner } from "@/components/planner/interface";
import { Rosto, Rostos } from "@/components/planner/rosto";
import { HUMORES, nomeHumor } from "@/lib/planner-tipos";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const NOME_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
type Humor = Record<string, { humor: number; nota: string | null }>;

const p2 = (n: number) => String(n).padStart(2, "0");
const diasNoMes = (ano: number, m: number) => new Date(Date.UTC(ano, m + 1, 0)).getUTCDate();

/** Ano em pixels: um quadradinho por dia, pelo humor ou pelos hábitos feitos. */
export function Pixels({ ano, hoje, humor: doServidor, feitos, habitos }: { ano: number; hoje: string; humor: Humor; feitos: Record<string, number>; habitos: number }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const [humor, setHumor] = useState(doServidor);
  useEffect(() => setHumor(doServidor), [doServidor]);
  const [camada, setCamada] = useState<"humor" | "habitos">("humor");
  const [numeros, setNumeros] = useState(false);
  const esteAno = Number(hoje.slice(0, 4)) === ano;
  const [sel, setSel] = useState(esteAno ? hoje : `${ano}-12-31`);
  const grade = useRef<HTMLDivElement>(null);
  const focar = useRef(false);

  const teto = Math.max(habitos, 1, ...Object.values(feitos));
  const tom = (q: number) => (q ? Math.min(4, Math.max(1, Math.ceil((q / teto) * 4))) : 0);

  useEffect(() => {
    if (!focar.current) return;
    focar.current = false;
    grade.current?.querySelector<HTMLElement>(`[data-dia="${sel}"]`)?.focus();
  }, [sel]);

  function gravar(dia: string, n: number | null, nota?: string | null, quieto = false) {
    const antes = humor[dia];
    setHumor((h) => {
      const c = { ...h };
      if (n === null) delete c[dia];
      else c[dia] = { humor: n, nota: nota === undefined ? (h[dia]?.nota ?? null) : nota };
      return c;
    });
    comecar(async () => {
      const r = await marcarHumor(dia, n, nota).catch(() => ({ ok: false, mensagem: "Sem conexão. Tente de novo." }));
      if (!r.ok)
        setHumor((h) => {
          const c = { ...h };
          if (antes) c[dia] = antes;
          else delete c[dia];
          return c;
        });
      // limpar o dia leva a anotação junto: dá para voltar atrás
      const acao = r.ok && n === null && antes ? { rotulo: "Desfazer", fazer: () => gravar(dia, antes.humor, antes.nota, true) } : undefined;
      if (!quieto || !r.ok) toast(r.mensagem, { erro: !r.ok, acao });
      router.refresh();
    });
  }

  function andar(e: React.KeyboardEvent) {
    const deitado = window.matchMedia("(max-width: 760px)").matches; // no celular os meses são as colunas
    const passo = ({ ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] } as Record<string, [number, number]>)[e.key];
    if (!passo) return;
    e.preventDefault();
    const [dm, dd] = deitado ? [passo[1], passo[0]] : passo;
    const [, mm, d] = sel.split("-").map(Number);
    const m = Math.max(0, Math.min(11, mm - 1 + dm));
    const novo = `${ano}-${p2(m + 1)}-${p2(Math.max(1, Math.min(diasNoMes(ano, m), d + dd)))}`;
    if (novo > hoje || novo === sel) return;
    focar.current = true;
    setSel(novo);
  }

  const marcado = humor[sel];
  const [, sm, sd] = sel.split("-").map(Number);
  const ehHoje = sel === hoje;
  const contagem = useMemo(() => HUMORES.map((_, i) => Object.values(humor).filter((h) => h.humor === i + 1).length), [humor]);
  const maior = Math.max(1, ...contagem);
  const faixas = [4, 3, 2, 1].map((t) => {
    const qs = Array.from({ length: teto }, (_, i) => i + 1).filter((q) => tom(q) === t);
    return { t, nome: qs.length ? (qs.length > 1 ? `${qs[0]} ${qs.length > 2 ? "a" : "ou"} ${qs[qs.length - 1]} hábitos` : `${qs[0]} ${qs[0] === 1 ? "hábito" : "hábitos"}`) : "", n: Object.values(feitos).filter((q) => tom(q) === t).length };
  });
  const maiorF = Math.max(1, ...faixas.map((f) => f.n));

  return (
    <>
      <header className="pl-top">
        <div>
          <h1>Meu ano</h1>
          <div className="pl-sub">{ano}, um quadradinho por dia. Os livros ficam embaixo.</div>
        </div>
        <div className="pl-r">
          <div className="flex items-center gap-1">
            {ano > 2000 && (
              <Link href={`/pixels?ano=${ano - 1}`} className="pl-icm" aria-label={`Ver ${ano - 1}`} title={String(ano - 1)}>
                <ChevronLeft size={18} strokeWidth={1.8} />
              </Link>
            )}
            {!esteAno && (
              <Link href={ano + 1 === Number(hoje.slice(0, 4)) ? "/pixels" : `/pixels?ano=${ano + 1}`} className="pl-icm" aria-label={`Ver ${ano + 1}`} title={String(ano + 1)}>
                <ChevronRight size={18} strokeWidth={1.8} />
              </Link>
            )}
          </div>
          <div className="pl-seg" role="group" aria-label="Camada">
            <button type="button" aria-pressed={camada === "humor"} onClick={() => setCamada("humor")}>
              Humor
            </button>
            <button type="button" aria-pressed={camada === "habitos"} onClick={() => setCamada("habitos")}>
              Hábitos
            </button>
          </div>
          <button type="button" className="pl-fl" aria-pressed={numeros} onClick={() => setNumeros((v) => !v)}>
            Números
          </button>
        </div>
      </header>

      <div className="pl-grid pl-gP">
        <section className="pl-card pl-s9 pl-l9 pl-u9 pl-px-c" aria-label={`${ano}, dia por dia`}>
          <div className="pl-px" ref={grade} role="group" aria-label={`${ano}: use as setas para andar pelos dias`} onKeyDown={andar}>
            <span className="pl-px-l" aria-hidden />
            {Array.from({ length: 31 }, (_, i) => (
              <span key={i} className="pl-px-l" aria-hidden>
                {i + 1}
              </span>
            ))}
            {MESES.map((nome, m) => [
              <span key={nome} className="pl-px-l pl-px-m" aria-hidden>
                {nome}
              </span>,
              ...Array.from({ length: 31 }, (_, i) => {
                const d = i + 1;
                if (d > diasNoMes(ano, m)) return <span key={`${m}-${d}`} />;
                const iso = `${ano}-${p2(m + 1)}-${p2(d)}`;
                const h = humor[iso]?.humor ?? 0;
                const q = feitos[iso] ?? 0;
                const v = camada === "humor" ? h : q;
                const fut = iso > hoje;
                const oque = camada === "humor" ? (h ? nomeHumor(h) : "sem marca") : q ? `${q} ${q === 1 ? "hábito" : "hábitos"}` : "nenhum hábito";
                return (
                  <button
                    key={iso}
                    type="button"
                    data-dia={iso}
                    className={`pl-pxd ${v ? (camada === "habitos" ? `pl-pxt-${tom(q)}` : "") : "pl-vz0"} ${fut ? "fut" : ""} ${iso === hoje ? "hj" : ""} ${iso === sel ? "sel" : ""}`}
                    style={h && camada === "humor" ? { background: `var(--humor-${h})` } : undefined}
                    disabled={fut}
                    aria-disabled={fut || undefined}
                    tabIndex={iso === sel ? 0 : -1}
                    aria-current={iso === sel || undefined}
                    aria-label={`${d} de ${NOME_MES[m]}, ${fut ? "ainda não chegou" : oque}`}
                    title={fut ? undefined : `${d} de ${NOME_MES[m]}: ${oque}`}
                    onClick={() => setSel(iso)}
                  >
                    {numeros && v ? v : ""}
                  </button>
                );
              }),
            ])}
          </div>
          <div className="pl-px-f">
            <span>Toque em um dia para marcar ou mudar.</span>
            <span className="pl-px-lg">
              {camada === "humor"
                ? HUMORES.map((nome, i) => (
                    <span key={nome}>
                      <i className="pl-lg" style={{ background: `var(--humor-${i + 1})` }} />
                      {i + 1} {nome}
                    </span>
                  ))
                : [...faixas].reverse().map((f) => f.nome && (
                    <span key={f.t}>
                      <i className={`pl-lg pl-pxt-${f.t}`} />
                      {f.nome}
                    </span>
                  ))}
              <span>
                <i className="pl-lg pl-vz0" />
                {camada === "humor" ? "sem marca" : "nenhum"}
              </span>
            </span>
          </div>
        </section>

        <aside className="pl-s3 pl-l3 pl-u3 pl-px-a">
          <section className="pl-card" aria-live="polite">
            <div className="pl-card-h">
              <h2>{ehHoje ? "Como foi hoje?" : `${sd} de ${NOME_MES[sm - 1]}`}</h2>
              {!ehHoje && esteAno && (
                <div className="pl-r">
                  <button type="button" className="pl-link" onClick={() => setSel(hoje)}>
                    Hoje
                  </button>
                </div>
              )}
            </div>
            <Rostos valor={marcado?.humor ?? null} escolher={(n) => gravar(sel, n)} rotulo={ehHoje ? "Como foi hoje" : `Como foi ${sd} de ${NOME_MES[sm - 1]}`} />
            <Linha
              key={`${sel}${marcado ? "" : "-"}`}
              nota={marcado?.nota ?? ""}
              pode={!!marcado}
              guardar={(t) => marcado && gravar(sel, marcado.humor, t || null)}
              rotulo={ehHoje ? "Uma linha sobre o dia" : "Uma linha sobre esse dia"}
            />
            {camada === "habitos" && <p className="pl-m13 mt-3">{feitos[sel] ? `${feitos[sel]} ${feitos[sel] === 1 ? "hábito feito" : "hábitos feitos"} nesse dia.` : "Nenhum hábito marcado nesse dia."}</p>}
          </section>
          <section className="pl-card">
            <div className="pl-card-h">
              <h2>{camada === "habitos" ? "Hábitos por dia" : esteAno ? "O ano até aqui" : `Como foi ${ano}`}</h2>
            </div>
            {camada === "humor"
              ? [5, 4, 3, 2, 1].map((n) => (
                  <div key={n} className="pl-ds">
                    <span className="pl-ds-n">
                      <Rosto n={n} tamanho={22} />
                      {nomeHumor(n)}
                    </span>
                    <div className="pl-pb">
                      <i style={{ width: `${(contagem[n - 1] / maior) * 100}%`, background: `var(--humor-${n})` }} />
                    </div>
                    <b>{contagem[n - 1]}</b>
                  </div>
                ))
              : faixas.map(
                  (f) =>
                    f.nome && (
                      <div key={f.t} className="pl-ds">
                        <span className="pl-ds-n">
                          <i className={`pl-lg pl-pxt-${f.t}`} />
                          {f.nome}
                        </span>
                        <div className="pl-pb">
                          <i className={`pl-pxt-${f.t}`} style={{ width: `${(f.n / maiorF) * 100}%` }} />
                        </div>
                        <b>{f.n}</b>
                      </div>
                    ),
                )}
            <p className="pl-nota-p">
              <Lock size={15} strokeWidth={1.8} aria-hidden /> Só você vê esta página.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

function Linha({ nota, pode, guardar, rotulo }: { nota: string; pode: boolean; guardar: (t: string) => void; rotulo: string }) {
  const [t, setT] = useState(nota);
  const salvo = useRef(nota);
  const sair = () => {
    if (t.trim() === salvo.current) return;
    salvo.current = t.trim();
    guardar(t.trim());
  };
  return <input className="campo mt-4" maxLength={200} aria-label={rotulo} placeholder={pode ? rotulo : "Escolha uma carinha antes"} disabled={!pode} value={t} onChange={(e) => setT(e.target.value)} onBlur={sair} onKeyDown={(e) => e.key === "Enter" && sair()} />;
}
