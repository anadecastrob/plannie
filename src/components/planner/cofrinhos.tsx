"use client";

import { Pencil, Plus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { arquivarCofrinho, moverCofrinho, salvarCofrinho, salvarOrcamento } from "@/acoes/cofrinhos";
import { lancar } from "@/acoes/central";
import { Janela } from "@/components/planner/janela";
import { usePlanner } from "@/components/planner/interface";
import { CATEGORIAS_PESSOAIS } from "@/lib/central-tipos";
import type { CofrinhoTela } from "@/lib/financas-pessoais";
import { TONS, type Tom } from "@/lib/planner-tipos";

const NOME_TOM: Record<Tom, string> = { ceu: "azul", broto: "verde", lavanda: "lilás", mel: "amarelo", coral: "rosa" };
const rs = (c: number) => `R$ ${(c / 100).toLocaleString("pt-BR", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** "1.300,50" → centavos. Vazio ou texto estranho → null. */
const centavos = (v: string) => {
  const t = v.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(t)) return null;
  const n = Number(/^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
const mesCurto = (p: string) => new Date(`${p}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).replace(" de ", " ").replace(".", "");
const SEM_REDE = { ok: false, mensagem: "Sem conexão. Tente de novo." };

const CORPO = "M34 34 C44 22 62 16 82 16 C116 16 138 36 138 62 C138 80 128 93 114 100 L112 116 Q111 120 106 120 L97 120 Q92 120 91 116 L90 107 C80 109 70 109 61 107 L60 116 Q59 120 54 120 L45 120 Q40 120 39 116 L37 99 C30 94 25 88 22 81 L12 78 Q7 76 7 71 L7 58 Q7 53 12 52 L20 49 C22 43 26 38 30 35 L25 20 Q25 15 30 17 L46 25 Z";

/** O porquinho enche de baixo para cima com o valor guardado (desenho original). */
export function Porco({ pct, tom, id, w = 132, i = 0 }: { pct: number; tom: string; id: string; w?: number; i?: number }) {
  const y = 122 - 1.08 * Math.max(0, Math.min(100, pct));
  const tinta = `var(--${tom}-ink)`;
  return (
    <svg className="pl-pig" width={w} viewBox="0 0 152 126" role="img" aria-label={`${pct}% cheio`}>
      <defs>
        <clipPath id={`pig-${id}`}>
          <path d={CORPO} />
        </clipPath>
      </defs>
      <path d="M137 56 q9 -3 8 -11 q-1 -6 -6 -4" fill="none" stroke={tinta} strokeWidth="3.5" strokeLinecap="round" />
      <g clipPath={`url(#pig-${id})`}>
        <rect width="152" height="126" fill={`var(--${tom}-bg)`} />
        {pct > 0 && (
          <g className="pl-enche" style={{ ["--i" as string]: i }}>
            <path d={`M-40 ${y} q12 -7 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 V130 H-40Z`} fill={`var(--${tom}-bar)`} />
          </g>
        )}
      </g>
      <path d={CORPO} fill="none" stroke={tinta} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M72 27 Q84 24 96 27" stroke={tinta} strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="40" cy="52" r="3.6" fill={tinta} />
      <path d="M13 62 v6 M18 62 v6" stroke={tinta} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const pctDe = (c: CofrinhoTela) => (c.valor >= c.alvo ? 100 : Math.max(0, Math.min(99, Math.floor((c.valor / c.alvo) * 100))));

export function Cofrinhos({ lista, mesAtual }: { lista: CofrinhoTela[]; mesAtual: string }) {
  const [mover, setMover] = useState<CofrinhoTela | null>(null);
  const [editar, setEditar] = useState<CofrinhoTela | "novo" | null>(null);
  const { toast } = usePlanner();
  const router = useRouter();
  const [, comecar] = useTransition();
  const ativos = lista.filter((c) => !c.arquivado);
  const guardados = lista.filter((c) => c.arquivado);
  return (
    <>
      <div className="pl-cfs">
        {ativos.map((c, i) => {
          const pct = pctDe(c);
          const cheio = c.valor >= c.alvo;
          const passou = !!c.prazo && c.prazo < mesAtual;
          return (
            <article key={c.id} className="pl-cf">
              <Porco pct={pct} tom={c.tom} id={c.id} i={i} />
              <div className="pl-cf-t">
                <div className="pl-cf-n">
                  <b>{c.nome}</b>
                  <span>{cheio ? "completo" : `${pct}%`}</span>
                </div>
                <div className="pl-cf-v">{rs(c.valor)}</div>
                <div className="pl-m13">de {rs(c.alvo)}</div>
                <div className="pl-m13">{cheio ? "Pronto para usar." : c.porMes ? `${rs(Math.ceil(c.porMes / 100) * 100)} por mês até ${mesCurto(c.prazo!)}` : passou ? `O prazo era ${mesCurto(c.prazo!)}. Dá para mudar.` : "Sem prazo."}</div>
                <div className="pl-cf-b">
                  <button type="button" className="btn btn-linha btn-sm" onClick={() => setMover(c)} aria-label={`${cheio ? "Usar" : "Guardar"}: ${c.nome}`}>
                    {cheio ? "Usar" : "Guardar"}
                  </button>
                  <button type="button" className="pl-icm" aria-label={`Mudar ${c.nome}`} title="Mudar" onClick={() => setEditar(c)}>
                    <Pencil size={15} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        <button type="button" className="pl-cf pl-cf-n0" onClick={() => setEditar("novo")}>
          <Plus size={18} strokeWidth={1.8} />
          {lista.length ? "Novo cofrinho" : "Criar o primeiro cofrinho"}
        </button>
      </div>
      {guardados.length > 0 && (
        <details className="pl-pausa-l" style={{ marginTop: 14, paddingBottom: 0 }}>
          <summary>Arquivados ({guardados.length})</summary>
          <ul>
            {guardados.map((c) => (
              <li key={c.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">
                  {c.nome} · {rs(c.valor)}
                </span>
                <button
                  type="button"
                  className="btn btn-fantasma btn-sm"
                  onClick={() =>
                    comecar(async () => {
                      const r = await arquivarCofrinho(c.id, false).catch(() => SEM_REDE);
                      toast(r.mensagem, { erro: !r.ok });
                      router.refresh();
                    })
                  }
                >
                  Trazer de volta
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {mover && <Mover c={mover} fechar={() => setMover(null)} />}
      {editar && <Editar c={editar === "novo" ? null : editar} mesAtual={mesAtual} fechar={() => setEditar(null)} />}
    </>
  );
}

function Mover({ c, fechar }: { c: CofrinhoTela; fechar: () => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const cheio = c.valor >= c.alvo;
  const [tirar, setTirar] = useState(cheio);
  const [texto, setTexto] = useState("");
  const v = centavos(texto);
  const demais = tirar && v !== null && v > c.valor;
  const aviso = texto && v === null ? "Escreva só o valor, por exemplo 200 ou 1.300,50." : demais ? (c.valor ? `Só há ${rs(c.valor)} neste cofrinho.` : "Este cofrinho está vazio.") : v && !tirar && !cheio && c.valor + v >= c.alvo ? "Com isso o cofrinho fica completo." : "";
  const sugestoes = tirar ? (c.valor ? [c.valor] : []) : [5000, 10000, 20000, ...(c.porMes ? [Math.ceil(c.porMes / 100) * 100] : [])].filter((x, i, a) => a.indexOf(x) === i);
  const enviar = () => {
    if (!v || demais || pendente) return;
    comecar(async () => {
      const r = await moverCofrinho(c.id, tirar ? -v : v).catch(() => SEM_REDE);
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  };
  return (
    <Janela
      titulo={c.nome}
      sub={`${rs(c.valor)} de ${rs(c.alvo)}`}
      fechar={fechar}
      largura={440}
      rodape={(sair) => (
        <>
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button type="button" className="btn btn-acao" onClick={enviar} disabled={!v || demais || pendente}>
            {pendente ? "Salvando…" : `${tirar ? "Tirar" : "Guardar"}${v ? ` ${rs(v)}` : ""}`}
          </button>
        </>
      )}
    >
      <div className="pl-cf-ov">
        <Porco pct={pctDe(c)} tom={c.tom} id={`ov-${c.id}`} w={160} />
      </div>
      <div className="pl-seg pl-cf-s" role="radiogroup" aria-label="Movimento">
        <button type="button" role="radio" aria-checked={!tirar} onClick={() => setTirar(false)}>
          Guardar
        </button>
        <button type="button" role="radio" aria-checked={tirar} onClick={() => setTirar(true)}>
          Tirar
        </button>
      </div>
      <label className="mt-4 block">
        <span className="pl-label mb-1.5 block">Valor</span>
        <span className="pl-cf-i">
          R$
          <input inputMode="decimal" autoFocus autoComplete="off" placeholder="200" value={texto} onChange={(e) => setTexto(e.target.value)} aria-describedby="cf-aviso" aria-invalid={demais || undefined} onKeyDown={(e) => e.key === "Enter" && enviar()} />
        </span>
      </label>
      <div className="pl-fil mt-3">
        {sugestoes.map((s) => (
          <button key={s} type="button" className="pl-fl" onClick={() => setTexto((s / 100).toLocaleString("pt-BR", { minimumFractionDigits: s % 100 ? 2 : 0 }))}>
            {tirar ? "Tudo" : (s / 100).toLocaleString("pt-BR")}
          </button>
        ))}
      </div>
      <p className="pl-cf-e mt-3" id="cf-aviso" role="status">
        {aviso}
      </p>
      <p className="pl-m13" style={{ textWrap: "pretty" }}>
        É uma anotação: a Central não move dinheiro do banco. Guardar não conta como gasto.
      </p>
    </Janela>
  );
}

function Editar({ c, mesAtual, fechar }: { c: CofrinhoTela | null; mesAtual: string; fechar: () => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [nome, setNome] = useState(c?.nome ?? "");
  const [alvo, setAlvo] = useState(c ? (c.alvo / 100).toLocaleString("pt-BR", { minimumFractionDigits: c.alvo % 100 ? 2 : 0 }) : "");
  const [prazo, setPrazo] = useState(c?.prazo ?? "");
  const [tom, setTom] = useState<string>(c?.tom ?? "broto");
  const fazer = (f: () => Promise<{ ok: boolean; mensagem: string }>) =>
    comecar(async () => {
      const r = await f().catch(() => SEM_REDE);
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  return (
    <Janela
      titulo={c ? "Mudar cofrinho" : "Novo cofrinho"}
      sub="Anote o que você já separa. O dinheiro continua onde está."
      fechar={fechar}
      largura={480}
      rodape={(sair) => (
        <>
          {c && (
            <button type="button" className="btn btn-fantasma" style={{ marginRight: "auto" }} disabled={pendente} onClick={() => fazer(() => arquivarCofrinho(c.id, true))}>
              Arquivar
            </button>
          )}
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button type="button" className="btn btn-acao" disabled={pendente} onClick={() => fazer(() => salvarCofrinho({ nome, tom, alvo: centavos(alvo) ?? 0, prazo: prazo || null }, c?.id))}>
            {pendente ? "Salvando…" : c ? "Salvar" : "Criar"}
          </button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <label className="block">
          <span className="pl-label mb-1.5 block">Nome</span>
          <input className="campo" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Reserva" autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="pl-label mb-1.5 block">Quero juntar (R$)</span>
            <input className="campo" value={alvo} onChange={(e) => setAlvo(e.target.value)} inputMode="decimal" placeholder="6.000" />
          </label>
          <label className="block">
            <span className="pl-label mb-1.5 block">Até (opcional)</span>
            <input className="campo" type="month" min={c ? undefined : mesAtual} value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </label>
        </div>
        <div>
          <span className="pl-label mb-1.5 block">Cor</span>
          <Cores tom={tom} setTom={setTom} />
        </div>
      </div>
    </Janela>
  );
}

export function Cores({ tom, setTom }: { tom: string; setTom: (t: string) => void }) {
  return (
    <div className="flex gap-2.5" role="radiogroup" aria-label="Cor">
      {TONS.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={tom === t} aria-label={NOME_TOM[t]} title={NOME_TOM[t]} className="h-9 w-9 rounded-full" style={{ background: `var(--${t}-bar)`, outline: tom === t ? "2.5px solid var(--ink)" : "none", outlineOffset: 2 }} onClick={() => setTom(t)} />
      ))}
    </div>
  );
}

// --------------------------------------------------------- orçamento e lançar

/** Botões do topo: Editar orçamento e Lançar, cada um na sua janela. */
export function BotoesFinancas({ orcamentos, abrirOrcamento, dia }: { orcamentos: Record<string, number>; abrirOrcamento: boolean; dia: string }) {
  const [tela, setTela] = useState<"orcamento" | "lancar" | null>(abrirOrcamento ? "orcamento" : null);
  const caminho = usePathname();
  const router = useRouter();
  const fechar = () => {
    setTela(null);
    if (abrirOrcamento) router.replace(caminho, { scroll: false });
  };
  return (
    <>
      <button type="button" className="btn btn-linha" onClick={() => setTela("orcamento")}>
        {Object.keys(orcamentos).length ? "Editar orçamento" : "Definir orçamento"}
      </button>
      <button type="button" className="btn btn-acao" onClick={() => setTela("lancar")}>
        <Plus size={16} strokeWidth={2} /> Lançar
      </button>
      {tela === "orcamento" && <Orcamento atual={orcamentos} fechar={fechar} />}
      {tela === "lancar" && <Lancar dia={dia} fechar={fechar} />}
    </>
  );
}

const GASTOS = CATEGORIAS_PESSOAIS.filter((c) => c !== "Salário" && c !== "Outras entradas");

function Orcamento({ atual, fechar }: { atual: Record<string, number>; fechar: () => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(GASTOS.map((c) => [c, atual[c] ? (atual[c] / 100).toLocaleString("pt-BR", { minimumFractionDigits: atual[c] % 100 ? 2 : 0 }) : ""])));
  const lidos = GASTOS.map((c) => [c, v[c].trim() ? centavos(v[c]) : 0] as const);
  const errado = lidos.find(([, x]) => x === null)?.[0];
  const total = lidos.reduce((s, [, x]) => s + (x ?? 0), 0);
  const salvar = () =>
    comecar(async () => {
      const r = await salvarOrcamento(Object.fromEntries(lidos.map(([c, x]) => [c, x ?? 0]))).catch(() => SEM_REDE);
      toast(r.mensagem, { erro: !r.ok });
      if (r.ok) {
        fechar();
        router.refresh();
      }
    });
  return (
    <Janela
      titulo="Orçamento do mês"
      sub="Quanto você quer gastar, no máximo, em cada coisa. Vale para todos os meses."
      fechar={fechar}
      largura={560}
      rodape={(sair) => (
        <>
          <span style={{ marginRight: "auto" }} className="pl-vl">
            Total: {rs(total)}
          </span>
          <button type="button" className="btn btn-linha" onClick={sair}>
            Cancelar
          </button>
          <button type="button" className="btn btn-acao" onClick={salvar} disabled={!!errado || pendente}>
            {pendente ? "Salvando…" : "Salvar"}
          </button>
        </>
      )}
    >
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {GASTOS.map((c) => (
          <label key={c} className="block">
            <span className="pl-label mb-1.5 block">{c}</span>
            <input className="campo" inputMode="decimal" placeholder="sem limite" value={v[c]} aria-invalid={errado === c || undefined} onChange={(e) => setV((o) => ({ ...o, [c]: e.target.value }))} />
          </label>
        ))}
      </div>
      <p className="pl-cf-e mt-3" role="status">
        {errado ? `Confira o valor de ${errado}: use números, como 1.300,00.` : ""}
      </p>
    </Janela>
  );
}

function Lancar({ dia, fechar }: { dia: string; fechar: () => void }) {
  const { toast } = usePlanner();
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const [tipo, setTipo] = useState("SAIDA");
  return (
    <Janela titulo="Lançar" sub="Conta, gasto ou dinheiro que entrou." fechar={fechar} largura={480}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          f.set("tipo", tipo);
          comecar(async () => {
            const r = (await lancar(null, f).catch(() => SEM_REDE)) ?? SEM_REDE;
            toast(r.mensagem ?? "", { erro: !r.ok });
            if (r.ok) {
              fechar();
              router.refresh();
            }
          });
        }}
      >
        <div className="pl-seg pl-cf-s" role="radiogroup" aria-label="Tipo">
          {[["SAIDA", "Saiu ou vai sair"], ["ENTRADA", "Entrou"]].map(([id, nome]) => (
            <button key={id} type="button" role="radio" aria-checked={tipo === id} onClick={() => setTipo(id)}>
              {nome}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="pl-label mb-1.5 block">O que é</span>
          <input name="descricao" className="campo" placeholder={tipo === "SAIDA" ? "Conta de luz" : "Salário"} required maxLength={160} autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="pl-label mb-1.5 block">Valor (R$)</span>
            <input name="valor" className="campo" inputMode="decimal" placeholder="180,00" required />
          </label>
          <label className="block">
            <span className="pl-label mb-1.5 block">Dia</span>
            <input name="vencimento" type="date" className="campo" defaultValue={dia} required />
          </label>
        </div>
        <label className="block">
          <span className="pl-label mb-1.5 block">Categoria</span>
          <select name="categoria" className="campo" key={tipo} defaultValue={tipo === "SAIDA" ? "Contas da casa" : "Salário"}>
            {CATEGORIAS_PESSOAIS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[14.5px]">
          <input type="checkbox" name="pago" className="h-4 w-4" key={`p${tipo}`} defaultChecked={tipo === "ENTRADA"} /> {tipo === "SAIDA" ? "Já paguei" : "Já recebi"}
        </label>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-acao" disabled={pendente}>
            {pendente ? "Salvando…" : "Lançar"}
          </button>
        </div>
      </form>
    </Janela>
  );
}
