import { Droplet, Dumbbell, Flame, Footprints, Lock, MoonStar } from "lucide-react";
import type { ReactNode } from "react";

import { TopoPagina } from "@/components/planner/blocos";
import { BotaoRegistrar, CartaoRespirar, CopoAgua, Refeicoes, TreinoHoje } from "@/components/planner/saude";
import { ehDona, exigirDona } from "@/lib/dona";
import type { Tom } from "@/lib/planner-tipos";
import { carregarSaude, horasTexto, META_PASSOS } from "@/lib/saude";

/** O título só aparece para a dona: para outras contas a página é "não encontrada". */
export async function generateMetadata() {
  return (await ehDona()) ? { title: "Saúde" } : {};
}
export const dynamic = "force-dynamic";

const ICO = { size: 16, strokeWidth: 1.8, className: "pl-ico" } as const;
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function Tile({ tom, icone, titulo, valor, sufixo, progresso, i }: { tom: Tom; icone: ReactNode; titulo: string; valor: string; sufixo: string; progresso: number; i: number }) {
  return (
    <div className={`pl-tile pl-t-${tom} pl-entra`} style={{ ["--i" as string]: i }}>
      <div className="pl-th">
        <span className="pl-ti" aria-hidden>
          {icone}
        </span>
        {titulo}
      </div>
      <div className="pl-tn">
        {valor}
        <small>{sufixo}</small>
      </div>
      <div className="pl-tb" aria-hidden>
        <i className="pl-growx" style={{ width: `${Math.max(0, Math.min(100, progresso))}%`, ["--i" as string]: i }} />
      </div>
    </div>
  );
}

export default async function Saude() {
  await exigirDona();
  const s = await carregarSaude();
  const minTreino = s.treino.filter((t) => t.feito).reduce((a, t) => a + t.minutos, 0);
  const minPlanejado = s.treino.reduce((a, t) => a + t.minutos, 0);
  const maxSono = Math.max(9, ...s.noites.map((n) => n.horas ?? 0));
  const passosTxt = s.passos >= 1000 ? s.passos.toLocaleString("pt-BR") : String(s.passos);
  return (
    <>
      <TopoPagina titulo="Saúde" sub="Água, movimento, sono e comida" direita={<BotaoRegistrar hoje={s.hoje} passos={s.passos} sono={s.ultimaNoite} />} />
      <div className="pl-privado pl-entra" style={{ ["--i" as string]: 0 }}>
        <Lock size={15} strokeWidth={1.8} aria-hidden />
        <span>
          <b>Só você vê.</b> Saúde fica fora da API dos agentes e das outras contas do painel.
        </span>
      </div>
      <div className="pl-tiles pl-tiles-5" style={{ marginTop: 0 }}>
        <Tile tom="ceu" icone={<Droplet {...ICO} />} titulo="Água" valor={String(s.agua?.copos ?? 0)} sufixo={s.agua ? `/ ${s.agua.meta} copos` : "sem hábito"} progresso={s.agua ? (s.agua.copos / s.agua.meta) * 100 : 0} i={1} />
        <Tile tom="broto" icone={<Footprints {...ICO} />} titulo="Passos" valor={passosTxt} sufixo={`/ ${META_PASSOS / 1000} mil`} progresso={(s.passos / META_PASSOS) * 100} i={2} />
        <Tile tom="lavanda" icone={<MoonStar {...ICO} />} titulo="Sono" valor={s.ultimaNoite !== null ? horasTexto(s.ultimaNoite) : "—"} sufixo={s.mediaSono !== null ? `média ${horasTexto(s.mediaSono)}` : "sem registro"} progresso={s.ultimaNoite !== null ? (s.ultimaNoite / 8) * 100 : 0} i={3} />
        <Tile tom="coral" icone={<Dumbbell {...ICO} />} titulo="Treino" valor={String(minTreino)} sufixo="min hoje" progresso={minPlanejado ? (minTreino / minPlanejado) * 100 : 0} i={4} />
        <Tile tom="mel" icone={<Flame {...ICO} />} titulo="Sequência" valor={String(s.sequencia)} sufixo={s.sequencia === 1 ? "dia se mexendo" : "dias se mexendo"} progresso={Math.min(100, (s.sequencia / 14) * 100)} i={5} />
      </div>

      <div className="pl-grid">
        <section className="pl-card pl-s4 pl-entra" style={{ ["--i" as string]: 6 }}>
          <div className="pl-card-h">
            <h2>Água de hoje</h2>
            <div className="pl-r">
              <span className="pl-chip">hábito</span>
            </div>
          </div>
          <CopoAgua copos={s.agua?.copos ?? 0} meta={s.agua?.meta ?? 8} temHabito={!!s.agua} />
        </section>

        <section className="pl-card pl-s4 pl-entra" style={{ ["--i" as string]: 7 }}>
          <div className="pl-card-h">
            <h2>Sono</h2>
            <div className="pl-r">
              <span className="pl-chip">7 noites</span>
            </div>
          </div>
          <div className="pl-sono" role="img" aria-label={`Sono das últimas 7 noites${s.mediaSono !== null ? `, média ${horasTexto(s.mediaSono)}` : ""}`}>
            {s.noites.map((n, i) => (
              <div key={n.dia} title={n.horas !== null ? horasTexto(n.horas) : "sem registro"}>
                <div className={`pl-grow ${n.horas === null ? "vazio" : ""}`} style={{ ["--i" as string]: i, height: n.horas !== null ? `${Math.max(6, (n.horas / maxSono) * 110)}px` : "6px", background: i === 6 ? "var(--lavanda-bar)" : "color-mix(in oklab, var(--lavanda-bar) 40%, transparent)" }} />
                <div className="pl-mono pl-muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                  {DIAS[new Date(`${n.dia}T12:00:00Z`).getUTCDay()]}
                </div>
              </div>
            ))}
          </div>
          {s.noites.every((n) => n.horas === null) && <p className="pl-vazio" style={{ marginTop: 10 }}>Sem noites registradas. Use Registrar › Sono.</p>}
        </section>

        <section className="pl-card pl-s4 pl-entra" style={{ ["--i" as string]: 8 }}>
          <div className="pl-card-h">
            <h2>Treino de hoje</h2>
            <div className="pl-r">{minPlanejado > 0 && <span className="pl-chip">{minPlanejado} min</span>}</div>
          </div>
          <TreinoHoje itens={s.treino} hoje={s.hoje} />
        </section>

        <section className="pl-card pl-s4 pl-entra" style={{ ["--i" as string]: 9 }}>
          <div className="pl-card-h">
            <h2>Respirar</h2>
            <div className="pl-r">
              <span className="pl-muted" style={{ fontSize: 13 }}>
                Um minuto basta
              </span>
            </div>
          </div>
          <CartaoRespirar />
        </section>

        <section className="pl-card pl-s8 pl-entra" style={{ ["--i" as string]: 10 }}>
          <div className="pl-card-h">
            <h2>Refeições da semana</h2>
            <div className="pl-r">
              <span className="pl-chip">clique para escrever</span>
            </div>
          </div>
          <Refeicoes semana={s.refeicoes} hoje={s.hoje} />
        </section>
      </div>
    </>
  );
}
