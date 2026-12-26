import { Check } from "lucide-react";

import { TopoPagina } from "@/components/planner/blocos";
import { BotaoNovaMeta, BotaoRevisao, CartaoMeta, ListaMetas } from "@/components/planner/metas";
import { CartaoRotinaPlanos } from "@/components/planner/rotinas";
import { carregarMetas, progressoRevisao, sincronizarMetas } from "@/lib/metas";
import { PASSOS_REVISAO } from "@/lib/planner-tipos";
import { carregarRotinas } from "@/lib/rotinas";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Planos" };
export const dynamic = "force-dynamic";

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * A montanha.
 * Cadeia ao fundo, montanha com contornos curvos, lado na sombra, neve, sol e
 * morrinhos na frente. A trilha é uma curva suave em zigue-zague (Catmull-Rom
 * virando Bézier), pontilhada; cada bandeira fica no ponto da trilha da sua %.
 */
const trilhaPt = (p: number) => {
  const t = Math.min(100, Math.max(0, p)) / 100;
  const y = 372 - t * 290;
  const meia = ((y - 74) / 326) * 280; // meia largura da montanha nessa altura
  return [r1(330 - 0.6 * meia * Math.cos(2 * Math.PI * 1.6 * t)), r1(y)] as const;
};

/** Curva lisa passando pelos pontos (Catmull-Rom convertida em Bézier cúbica). */
function curvaLisa(pts: (readonly [number, number])[]) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const c1 = [r1(p1[0] + (p2[0] - p0[0]) / 6), r1(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [r1(p2[0] - (p3[0] - p1[0]) / 6), r1(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const PINHEIROS: [number, number, number][] = [[46, 352, 1], [74, 346, 0.8], [584, 344, 0.9], [612, 352, 1.1], [560, 356, 0.7]];

type MetaMt = { id: string; nome: string; pct: number; tom: string };

/** Quantas metas ganham marca na montanha; as outras viram "e mais N metas". */
const MAX_NA_MONTANHA = 10;
/** Distância mínima entre etiquetas, em unidades do desenho (cabe a 390 px, onde 1 unidade ≈ 0,56 px). */
const GAP_ETIQUETA = 40;

/**
 * Altura do desenho: a montanha cresce com o número de metas.
 * Até 3 metas, 400; cada meta a mais soma 50, até 700 (10 metas). A largura fica 640.
 */
const alturaMontanha = (n: number) => 400 + Math.min(300, Math.max(0, (Math.min(n, MAX_NA_MONTANHA) - 3) * 50));
/** Leva uma altura do desenho base (400) para a altura H, esticando a partir do chão. */
const esticaY = (y: number, H: number) => r1(H - (400 - y) * (H / 400));

/** Espalha etiquetas numa coluna: cada uma o mais perto da sua altura, nunca a menos de `gap` da vizinha. */
function espalhar(alvos: number[], min: number, max: number, gap: number) {
  const y = alvos.map((a) => Math.min(max, Math.max(min, a)));
  for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + gap);
  for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], i === y.length - 1 ? max : y[i + 1] - gap);
  for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], i === 0 ? min : y[i - 1] + gap);
  return y;
}

/**
 * Onde fica cada meta: o ponto exato da % na trilha, a bandeira (só se não
 * cobrir outra) e a etiqueta numa coluna do lado de fora, ligada por uma linha.
 * com % próximas as etiquetas se cobriam e com muitas metas
 * a montanha era recortada.
 */
function layoutMontanha(metas: MetaMt[], H: number) {
  const vis = [...metas].sort((a, b) => b.pct - a.pct).slice(0, MAX_NA_MONTANHA);
  const pts = vis.map((m, i) => {
    // metas com a mesma % (ou quase) ficam lado a lado na trilha
    const iguais = vis.slice(0, i).filter((o) => Math.abs(o.pct - m.pct) < 2).length;
    const [x0, y0] = trilhaPt(m.pct);
    return { m, x: r1(x0 + (iguais % 2 ? 1 : -1) * Math.ceil(iguais / 2) * 13), y: esticaY(y0, H) };
  });
  // bandeira só onde não cobre outra (as mais altas primeiro); as outras ficam só com o ponto
  const caixas: [number, number, number, number][] = [];
  const comBandeira = new Set<string>();
  for (const p of pts) {
    const c: [number, number, number, number] = [p.x - 3, p.y - 27, p.x + 18, p.y + 2];
    if (caixas.some((o) => c[0] < o[2] && o[0] < c[2] && c[1] < o[3] && o[1] < c[3])) continue;
    caixas.push(c);
    comBandeira.add(p.m.id);
  }
  // lado da etiqueta: o da bandeira em relação ao centro; no máximo 7 por lado
  let esq = pts.filter((p) => p.x < 330);
  let dir = pts.filter((p) => p.x >= 330);
  const porCentro = (l: typeof pts) => [...l].sort((a, b) => Math.abs(a.x - 330) - Math.abs(b.x - 330));
  while (esq.length > 7) {
    const p = porCentro(esq)[0];
    esq = esq.filter((q) => q !== p);
    dir = [...dir, p];
  }
  while (dir.length > 7) {
    const p = porCentro(dir)[0];
    dir = dir.filter((q) => q !== p);
    esq = [...esq, p];
  }
  const L = Math.max(110, Math.min(300, Math.min(...esq.map((p) => p.x), 999) - 16));
  const R = Math.min(530, Math.max(340, Math.max(...dir.map((p) => p.x + (comBandeira.has(p.m.id) ? 20 : 0)), 0) + 12));
  const coluna = (l: typeof pts, lado: "esq" | "dir") => {
    const ord = [...l].sort((a, b) => a.y - b.y);
    const ys = espalhar(
      ord.map((p) => p.y - 14),
      lado === "esq" ? 130 : 40,
      H - 22, // a etiqueta de baixo inteira (rodada 2: cortava uns 6 px com 3+ metas em 0%)
      GAP_ETIQUETA,
    );
    return ord.map((p, i) => ({ ...p, lado, ey: r1(ys[i]), ex: lado === "esq" ? L : R }));
  };
  return { itens: [...coluna(esq, "esq"), ...coluna(dir, "dir")], comBandeira, fora: metas.length - vis.length };
}

function Montanha({ metas, ano }: { metas: MetaMt[]; ano: string }) {
  const H = alturaMontanha(metas.length);
  const k = H / 400;
  const ponto = (p: number) => {
    const [x, y] = trilhaPt(p);
    return [x, esticaY(y, H)] as const;
  };
  const trilha = curvaLisa(Array.from({ length: 33 }, (_, i) => ponto((i / 32) * 100)));
  const pico = ponto(100);
  const { itens, comBandeira, fora } = layoutMontanha(metas, H);
  const proporcao = { aspectRatio: `640 / ${H}` };
  const porAltura = [...itens].sort((a, b) => a.m.pct - b.m.pct);
  return (
    <div className="pl-mt-ceu" style={proporcao} data-altura={H}>
      <div className="pl-mt-topo">
        <p className="pl-mt-tit">{ano ? `A montanha de ${ano}` : "A sua montanha"}</p>
        <p className="pl-mt-sub">{metas.length ? "Cada bandeira sobe conforme a meta anda." : "Crie uma meta e a primeira bandeira aparece."}</p>
        {fora > 0 && (
          <a className="pl-mt-mais" href="#metas-etapas">
            e mais {fora} {fora === 1 ? "meta" : "metas"} na lista
          </a>
        )}
      </div>
      <div className="pl-mt-cena" style={proporcao}>
        <svg className="pl-montanha" viewBox={`0 0 640 ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMax meet" role="img" aria-label={metas.length ? `Montanha das metas: ${metas.map((m) => `${m.nome} ${m.pct}%`).join(", ")}` : "Montanha das metas, ainda sem metas"}>
          <defs>
            <linearGradient id="pl-mt-corpo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--surface-2)" }} />
              <stop offset="1" style={{ stopColor: "var(--mel-bg)" }} />
            </linearGradient>
            <mask id="pl-mt-mostra" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height={H}>
              <path className="pl-draw" style={{ ["--len" as string]: 1 }} pathLength={1} d={trilha} stroke="#fff" strokeWidth="12" fill="none" strokeLinecap="round" />
            </mask>
          </defs>
          {/* sol e nuvens */}
          <circle cx="468" cy={esticaY(112, H)} r="26" fill="var(--mel-bg)" />
          <circle cx="468" cy={esticaY(112, H)} r="38" fill="var(--mel-bg)" opacity=".35" />
          <g fill="var(--surface)" opacity=".9">
            <ellipse cx="404" cy={esticaY(78, H)} rx="30" ry="8" />
            <ellipse cx="420" cy={esticaY(71, H)} rx="17" ry="9" />
            <ellipse cx="520" cy={esticaY(160, H)} rx="24" ry="6" />
          </g>
          {/* cadeia, montanha, sombra e neve: o desenho base (400) esticado para cima a partir do chão */}
          <g transform={H === 400 ? undefined : `translate(0 ${H}) scale(1 ${k}) translate(0 -400)`}>
            <path d="M0 262 C48 236 92 222 142 238 S228 226 262 212 S410 150 470 176 S580 214 640 196 V400 H0Z" fill="var(--lavanda-bg)" />
            <path d="M8 400 C104 334 222 182 302 98 Q330 68 358 98 C438 182 548 330 640 394 V400Z" fill="url(#pl-mt-corpo)" stroke="var(--line)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d="M330 76 Q346 82 358 98 C438 182 548 330 640 394 V400 H428 C404 300 366 176 330 76Z" fill="var(--ink)" opacity=".06" />
            <path d="M304 95 Q330 64 356 95 Q348 92 342 101 Q336 94 330 103 Q323 94 317 101 Q311 92 304 95Z" fill="#fff" stroke="var(--line)" strokeWidth="1" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
          {/* morrinhos e pinheiros na frente (não esticam, só descem com o chão) */}
          <g transform={H === 400 ? undefined : `translate(0 ${H - 400})`}>
            <path d="M0 400 V350 C44 334 104 334 160 352 S250 392 300 400Z" fill="var(--broto-bg)" />
            <path d="M640 400 V338 C598 328 540 336 494 360 S436 394 410 400Z" fill="var(--broto-bg)" />
            {PINHEIROS.map(([x, y, e]) => (
              <path key={x} d={`M${x} ${y - 26 * e} l${9 * e} ${18 * e} h${-5 * e} l${7 * e} ${12 * e} h${-22 * e} l${7 * e} ${-12 * e} h${-5 * e}z`} fill="var(--broto-bar)" opacity=".75" />
            ))}
          </g>
          {/* a trilha: pontilhada e lisa, aparece do pé até o topo */}
          <path d={trilha} mask="url(#pl-mt-mostra)" stroke="var(--muted)" strokeWidth="2.6" strokeDasharray="0.1 8" fill="none" strokeLinecap="round" opacity=".8" />
          <circle cx={pico[0]} cy={pico[1]} r="3.5" fill="var(--muted)" />
          {/* linhas que ligam cada ponto à etiqueta */}
          {itens.map((p) => (
            <polyline key={`l${p.m.id}`} points={`${p.x},${p.y} ${p.lado === "esq" ? p.ex + 6 : p.ex - 6},${p.ey} ${p.ex},${p.ey}`} fill="none" stroke="var(--muted)" strokeWidth="1.1" opacity=".55" />
          ))}
          {porAltura.map((p, i) => (
            <g key={p.m.id} className="pl-bandeira" style={{ ["--i" as string]: i }}>
              <title>{`${p.m.nome}: ${p.m.pct}%`}</title>
              {comBandeira.has(p.m.id) && (
                <>
                  <line x1={p.x} y1={p.y} x2={p.x} y2={p.y - 26} stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" />
                  <path d={`M${p.x} ${p.y - 26} q9 1 17 4.5 q-8 3.5 -17 6z`} fill={`var(--${p.m.tom}-bar)`} />
                </>
              )}
              <circle cx={p.x} cy={p.y} r="4.2" fill={`var(--${p.m.tom}-bar)`} stroke="var(--ink)" strokeWidth="1.4" />
            </g>
          ))}
        </svg>
        {itens.length > 0 && (
          <ul className="pl-mt-etqs" aria-hidden="true">
            {itens.map((p) => (
              <li key={p.m.id} className={`pl-mt-etq pl-mt-${p.lado}`} title={`${p.m.nome}: ${p.m.pct}%`} style={{ top: `${r1((p.ey / H) * 100)}%`, ...(p.lado === "esq" ? { right: `${r1(100 - p.ex / 6.4)}%` } : { left: `${r1(p.ex / 6.4)}%` }) }}>
                <i style={{ background: `var(--${p.m.tom}-bar)` }} />
                {p.m.pct}%
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default async function Planos() {
  await exigirUsuario();
  await sincronizarMetas().catch((e) => console.error("[metas]", e));
  const [metas, rot, rev] = await Promise.all([carregarMetas(), carregarRotinas(), progressoRevisao()]);
  const media = metas.length ? Math.round(metas.reduce((a, m) => a + m.pct, 0) / metas.length) : 0;
  const anos = [...new Set(metas.map((m) => m.prazo?.slice(0, 4)).filter(Boolean))];
  const ano = anos.length === 1 ? anos[0]! : "";
  const tres = rev.respostas.tres ?? [];
  const botaoRev = rev.concluida ? "Ver a revisão de novo" : rev.passo > 0 ? "Continuar a revisão" : "Começar a revisão";
  return (
    <>
      <TopoPagina titulo="Planos" sub={metas.length ? `${metas.length} ${metas.length === 1 ? "meta" : "metas"}${ano ? ` para ${ano}` : ""} · você está a ${media}% do caminho` : "Metas, rotinas e a revisão da semana"} direita={<BotaoNovaMeta />} />
      <div className="pl-grid">
        <section className="pl-card pl-mt-card pl-s7 pl-l5 pl-u5 pl-ml1 pl-entra" style={{ ["--i" as string]: 1, padding: 0, overflow: "hidden" }}>
          <Montanha metas={metas} ano={ano} />
        </section>
        <section className="pl-card pl-s5 pl-l3 pl-u3 pl-ml1 pl-entra" style={{ ["--i" as string]: 2 }}>
          <div className="pl-card-h">
            <h2>Metas</h2>
            {metas.length > 0 && (
              <div className="pl-r">
                <a className="pl-mt-ver" href="#metas-etapas">
                  Ver todas
                </a>
              </div>
            )}
          </div>
          {metas.length === 0 && <p className="pl-vazio">Nenhuma meta ainda. Comece por uma que dê vontade.</p>}
          <ListaMetas metas={metas} />
        </section>

        <section className="pl-card pl-s12 pl-ml2 pl-entra" style={{ ["--i" as string]: 3 }}>
          <div className="pl-card-h">
            <h2>Rotinas</h2>
            <div className="pl-r">
              <span className="pl-chip">aparecem no Hoje na hora delas</span>
            </div>
          </div>
          <div className="pl-rots">
            {rot.rotinas.map((r) => (
              <CartaoRotinaPlanos key={r.id} r={r} />
            ))}
          </div>
        </section>

        <section id="metas-etapas" className="pl-card pl-s12 pl-l9 pl-u9 pl-ml3 pl-entra" style={{ ["--i" as string]: 4, scrollMarginTop: 20 }}>
          <div className="pl-card-h">
            <h2>Metas em etapas</h2>
            <div className="pl-r pl-r-quebra">
              <span className="pl-chip pl-chip-texto">as etapas vão para o Hoje: a próxima, ou nos dias da semana</span>
            </div>
          </div>
          {metas.length === 0 ? (
            <p className="pl-vazio">As metas aparecem aqui com as etapas e o porquê.</p>
          ) : (
            <div className="pl-metas">
              {metas.map((m, i) => (
                <CartaoMeta key={m.id} m={m} i={i} />
              ))}
            </div>
          )}
        </section>

        <section className="pl-card pl-s5 pl-l3 pl-u3 pl-ml3 pl-entra" style={{ ["--i" as string]: 5 }}>
          <div className="pl-card-h">
            <h2>Revisão semanal</h2>
            <div className="pl-r">
              <span className="pl-chip">{rev.concluida ? "feita" : "sábado ou domingo"}</span>
            </div>
          </div>
          {PASSOS_REVISAO.map((t, i) => {
            const feito = rev.concluida || i < rev.passo;
            return (
              <div key={t} className={`pl-row ${feito ? "pl-done" : ""}`}>
                <span className={`pl-ck ${feito ? "on" : ""}`} aria-hidden>
                  {feito && <Check strokeWidth={3} color="#fff" />}
                </span>
                <span className="pl-t">{t}</span>
              </div>
            );
          })}
          <BotaoRevisao texto={botaoRev} />
        </section>

        <section className="pl-card pl-s7 pl-l4 pl-u4 pl-ml1 pl-entra" style={{ ["--i" as string]: 6 }}>
          <div className="pl-card-h">
            <h2>As 3 da semana</h2>
            <div className="pl-r">
              <span className="pl-chip">sai do último passo da revisão</span>
            </div>
          </div>
          {tres.length === 0 ? (
            <p className="pl-vazio">Escolha no fim da revisão o que faria a semana valer a pena.</p>
          ) : (
            <ol className="pl-tres">
              {tres.map((t, i) => (
                <li key={i}>
                  <span className="pl-mono">{i + 1}</span>
                  <span>{t.titulo}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
