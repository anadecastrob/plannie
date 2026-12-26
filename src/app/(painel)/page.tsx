import { Flag, Inbox, MessageSquare, PiggyBank, Users } from "lucide-react";
import Link from "next/link";

import { Indicador, Motivo } from "@/components/planner/blocos";
import { Foco, NotasFixadas, Top3 } from "@/components/planner/cartoes-hoje";
import { HabitosV6 } from "@/components/planner/habitos";
import { Heroi } from "@/components/planner/heroi";
import { CartaoRotina } from "@/components/planner/rotinas";
import { AgendaCelular, LinhaDoTempo } from "@/components/planner/linha-do-tempo";
import { ComoVoceEsta } from "@/components/planner/rosto";
import { quando } from "@/components/ui";
import { gerarRecorrentes } from "@/lib/demandas";
import { ehDona } from "@/lib/dona";
import { sincronizarMetas } from "@/lib/metas";
import { carregarHoje, floresDe } from "@/lib/planner";
import { corForteArea } from "@/lib/planner-tipos";
import { carregarRotinas } from "@/lib/rotinas";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: { absolute: "Hoje · Central" } };
export const dynamic = "force-dynamic";

const ICO = { size: 16, strokeWidth: 1.8 } as const;
const reais = (c: number) => `R$ ${Math.round(c / 100).toLocaleString("pt-BR")}`;

/** Hoje (v6): lago, hábitos + Água, as 3 principais, Precisa de mim e indicadores; depois rotina na hora dela, Seu dia e o resto. */
export default async function Hoje() {
  const eu = await exigirUsuario();
  await gerarRecorrentes();
  await sincronizarMetas().catch((e) => console.error("[metas]", e));
  const dona = await ehDona();
  const [h, rot] = await Promise.all([carregarHoje(dona), carregarRotinas()]);
  const rj = rot.daJanela;
  const c = h.central;
  const primeiro = eu.nome.split(/\s+/)[0];
  const dataExtenso = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).replace("-feira", "");
  const flores = floresDe(h.habitos);
  const faltamTop = h.top3.filter((t) => !t.feito).length;
  const tagline = h.top3.length
    ? faltamTop
      ? `Faltam ${faltamTop} das ${h.top3.length} principais. O resto pode esperar.`
      : "As principais estão feitas. O resto pode esperar."
    : h.resto.length
      ? `${h.resto.length} ${h.resto.length === 1 ? "coisa" : "coisas"} para hoje. Escolha as 3 principais.`
      : c.precisa.length
        ? `${c.precisa.length} ${c.precisa.length === 1 ? "pedido espera" : "pedidos esperam"} você. Nenhum prazo vence hoje.`
        : "Nenhum prazo vence hoje.";

  const trabalhando = c.equipe.filter((l) => l.estado === "fazendo").length;
  const esperando = c.equipe.reduce((s, l) => s + l.esperandoAna, 0);
  const postsTexto = h.postsHoje.length ? h.postsHoje.map((p) => `${p.rede} ${p.hora}`).join(" · ") : "nenhum post hoje";
  const postsFeitos = h.postsHoje.filter((p) => p.status === "POSTADO").length;
  const agoraBloco = h.blocos.find((b) => h.agora.minutos >= b.inicio && h.agora.minutos < b.fim);
  const fimHoje = new Date(`${c.hoje}T12:00:00Z`).getTime();

  const g = h.gastar;
  const semDinheiro = !dona || !g;

  return (
    <div>
      <Heroi
        agoraInicial={h.agora}
        nome={primeiro}
        dataExtenso={dataExtenso}
        tagline={tagline}
        blocos={h.blocos.map((b) => ({ inicio: b.inicio, fim: b.fim, titulo: b.titulo, cor: corForteArea(b.area) }))}
        flores={flores}
        rotina={rj ? { tipo: rj.tipo, feitos: rj.passos.filter((p) => rj.feitos.includes(p.id) && !rj.pulados.includes(p.id)).length, total: rj.total } : null}
        proxima={rot.proxima ? { tipo: rot.proxima.tipo, texto: `${rot.proxima.nome} às ${rot.proxima.inicio.endsWith(":00") ? `${Number(rot.proxima.inicio.slice(0, 2))}h` : rot.proxima.inicio} · ${rot.proxima.passos.length} ${rot.proxima.passos.length === 1 ? "passo" : "passos"}` } : null}
      />

      <div className={`pl-grid pl-hoje ${dona ? "" : "pl-hoje-sem-hab"}`}>
        {/* v6: hábitos igual ao original + cartão Água (visual anterior: <Habitos> de cartoes-hoje.tsx, ver CENTRAL.md).
            Rodada 2: hábitos e Água são só da dona; outra conta não vê o bloco nem as lótus do lago. */}
        {dona && <HabitosV6 habitos={h.habitos} />}
        <Top3 top3={h.top3} resto={h.resto} candidatas={h.candidatas} />

        <section className="pl-card pl-s6 pl-l4 pl-u3 pl-o1 pl-entra" style={{ ["--i" as string]: 3 }} aria-labelledby="pl-precisa">
          <div className="pl-card-h">
            <span className="pl-ci" style={{ background: "var(--coral-bg)", color: "var(--coral-ink)" }} aria-hidden>
              <Flag size={18} strokeWidth={1.8} />
            </span>
            <h2 id="pl-precisa">Precisa de mim</h2>
            <div className="pl-r">
              <Link className="pl-link" href="/precisa">
                Ver tudo
              </Link>
            </div>
          </div>
          {c.precisa.length === 0 && <p className="pl-vazio">Nada esperando você.</p>}
          {c.precisa.slice(0, 4).map((d) => (
            <div key={d.id} className="pl-row pl-pq">
              <div style={{ minWidth: 0, flex: 1 }}>
                <Link href={`/demandas/${d.id}`} className="pl-t block hover:underline">
                  {d.titulo}
                </Link>
                <div className="pl-m">
                  <Motivo m={d.motivo} /> {d.criadaPor} · {quando(d.criadoEm)}
                </div>
              </div>
            </div>
          ))}
          {c.precisa.length > 4 && <p className="pl-m13 mt-2">e mais {c.precisa.length - 4}</p>}
        </section>

        <div className={`pl-tiles pl-tiles-hv pl-s12 pl-l4 pl-u9 pl-o1 ${semDinheiro ? "pl-tiles-3" : ""}`}>
          <Indicador tom="lavanda" icone={<Inbox {...ICO} />} titulo="Entrada" valor={c.entradasNovas} sufixo={c.entradasNovas === 1 ? "nova" : "novas"} texto={c.entradasNovas ? "esperando triagem" : "tudo triado"} progresso={c.entradas.length ? ((c.entradas.length - Math.min(c.entradas.length, c.entradasNovas)) / c.entradas.length) * 100 : 100} href="/entrada" i={4} />
          <Indicador tom="ceu" icone={<Users {...ICO} />} titulo="Equipe agora" valor={trabalhando} sufixo="trabalhando" texto={esperando ? `${esperando} esperando você` : "ninguém esperando você"} progresso={(trabalhando / Math.max(1, c.equipe.length)) * 100} href="/equipe" i={5} />
          {!semDinheiro && (
            <Indicador
              tom="mel"
              icone={<PiggyBank {...ICO} />}
              titulo="Pode gastar por dia"
              valor={g.temOrcamento ? Math.floor(g.porDia / 100) : 0}
              prefixo={g.temOrcamento ? "R$ " : undefined}
              frase={g.temOrcamento ? undefined : "Definir orçamento"}
              texto={!g.temOrcamento ? "diga quanto quer gastar no mês" : g.acima ? `${reais(g.acima)} acima do combinado` : "até o fim do mês"}
              progresso={g.temOrcamento ? Math.max(0, (g.sobra / g.orcamento) * 100) : 0}
              href={g.temOrcamento ? "/dinheiro" : "/dinheiro?orcamento=1"}
              i={6}
            />
          )}
          <Indicador tom="broto" icone={<MessageSquare {...ICO} />} titulo="Conteúdo" valor={h.postsHoje.length} sufixo={h.postsHoje.length === 1 ? "post hoje" : "posts hoje"} texto={postsTexto} progresso={h.postsHoje.length ? (postsFeitos / h.postsHoje.length) * 100 : 0} href="/conteudo" i={7} />
        </div>

        {rj && (
          <div className="pl-s12 pl-o2">
            <CartaoRotina r={rj} />
          </div>
        )}

        <LinhaDoTempo blocos={h.blocos} agoraInicial={h.agora} amanha={h.blocosAmanha} />
        <AgendaCelular blocos={h.blocos} agoraInicial={h.agora} />
        <Foco sessoes={h.sessoes} tituloAgora={agoraBloco?.titulo ?? null} />
        {dona && <ComoVoceEsta hoje={h.agora.iso} semana={h.humor.semana} />}
        {dona && <NotasFixadas notas={h.notas} />}

        <section className={`pl-card ${dona ? "pl-s12 pl-l6 pl-u8" : "pl-s8 pl-l12 pl-u3 pl-areas-u2"} pl-o3 pl-entra`} style={{ ["--i" as string]: 11 }} aria-labelledby="pl-areas">
          <div className="pl-card-h">
            <h2 id="pl-areas">Áreas</h2>
          </div>
          <div className="pl-areas pl-a4">
            {c.porArea.map((a) => {
              const hojeArea = c.abertas.filter((d) => d.areaFinal === a.id && d.prazo && d.prazo.getTime() <= fimHoje).length;
              return (
                <Link key={a.id} href={`/area/${a.slug}`} className="pl-area">
                  <span className="pl-dot" style={{ background: a.cor }} aria-hidden /> <span className="pl-an">{a.nome}</span>
                  <b className="pl-num">{a.abertas}</b>
                  <div className="pl-m">
                    {a.abertas === 1 ? "aberta" : "abertas"} · {hojeArea} para hoje
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
