import Link from "next/link";

import { ajustarPost, confirmarPostado, editarIdeia, editarPost, novaIdeia, novoPost, salvarNumeros, variasIdeias } from "@/acoes/conteudo";
import { Enviar, Form } from "@/components/cliente";
import { Icone } from "@/components/icones";
import { Campo } from "@/components/ui";
import { CAMPOS_NUMERO, ETAPAS_POST, estadoPost, FORMATOS, formato, horaDe, rede, REDES, STATUS_POST } from "@/lib/conteudo-tipos";
import { isoDia, reaisParaCampo } from "@/lib/datas";

export type OpcoesConteudo = { marcas: string[]; responsaveis: { nome: string; tipo: string }[]; ideias?: { id: string; titulo: string }[] };
type MidiaMini = { id: string; tipo: string; capa: boolean; miniatura: boolean };
export type PostCartao = { id: string; titulo: string; marca: string; rede: string; formato: string; status: string; publicarEm: Date | null; responsavel: string | null; legenda: string | null; midias: MidiaMini[]; passos: { feito: boolean }[]; aprovadoEm: Date | null };

// ------------------------------------------------------------ navegação

const ABAS = [
  { href: "/conteudo", nome: "Calendário", icone: "agenda" },
  { href: "/conteudo/ideias", nome: "Banco de ideias", icone: "ideia" },
  { href: "/conteudo/desempenho", nome: "Desempenho", icone: "grafico" },
] as const;

export function AbasConteudo({ aba }: { aba: (typeof ABAS)[number]["href"] }) {
  return (
    <nav aria-label="Conteúdo" className="-mx-1 mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-linha px-1 [scrollbar-width:none]">
      {ABAS.map((a) => (
        <Link key={a.href} href={a.href} aria-current={a.href === aba ? "page" : undefined} className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-1 text-[14px] font-semibold transition-colors ${a.href === aba ? "border-acao text-tinta" : "border-transparent text-tinta-3 hover:text-tinta"}`}>
          <Icone nome={a.icone} className="h-4 w-4" /> {a.nome}
        </Link>
      ))}
    </nav>
  );
}

// ------------------------------------------------------------ peças

export function SeloRede({ id }: { id: string }) {
  const r = rede(id);
  return (
    <span className="grid h-[22px] min-w-[22px] place-items-center rounded-[7px] px-1 text-[10.5px] font-bold leading-none text-white" style={{ background: r.cor }} title={r.nome}>
      <span aria-hidden>{r.sigla}</span>
      <span className="sr-only">{r.nome}</span>
    </span>
  );
}

export function SeloEstado({ p, agoraMs }: { p: { status: string; publicarEm: Date | null }; agoraMs: number }) {
  const e = estadoPost(p, agoraMs);
  return <span className={`selo ${e.cor}`}>{e.nome}</span>;
}

/** Miniatura: a primeira imagem, a capa do vídeo ou o próprio vídeo parado. */
export function Miniatura({ midias, className = "" }: { midias: MidiaMini[]; className?: string }) {
  const img = midias.find((m) => m.capa) ?? midias.find((m) => m.tipo.startsWith("image/"));
  const video = midias.find((m) => m.tipo.startsWith("video/"));
  const telas = midias.filter((m) => !m.capa).length;
  return (
    <span className={`relative block overflow-hidden bg-rebaixo ${className}`}>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/midias/${img.id}?mini=1`} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
      ) : video ? (
        <video src={`/midias/${video.id}#t=0.5`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center text-tinta-3">
          <Icone nome="conteudo" className="h-5 w-5" />
        </span>
      )}
      {video && (
        <span className="absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-[10px] text-white" aria-hidden>
          ▶
        </span>
      )}
      {!video && telas > 1 && <span className="num absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-1.5 text-[11px] leading-5 text-white">{telas}</span>}
    </span>
  );
}

/** Cartão da semana. */
export function CartaoPost({ p, agoraMs }: { p: PostCartao; agoraMs: number }) {
  const e = estadoPost(p, agoraMs);
  return (
    <Link href={`/conteudo/posts/${p.id}`} className="caixa-viva block overflow-hidden rounded-[14px] border border-linha bg-superficie shadow-[var(--sombra)]" style={{ borderLeft: `3px solid ${e.ponto}` }}>
      {!!p.midias.length && <Miniatura midias={p.midias} className="aspect-[4/5] w-full max-lg:aspect-[16/9]" />}
      <span className="block p-2.5">
        <span className="flex items-center gap-1.5">
          <SeloRede id={p.rede} />
          <span className="num text-[12.5px] font-medium">{horaDe(p.publicarEm) || "sem hora"}</span>
        </span>
        <span className="mt-1.5 line-clamp-3 block text-[13px] font-semibold leading-snug">{p.titulo}</span>
        <span className="mt-1 block truncate text-[11.5px] text-tinta-3">
          {p.marca} · {formato(p.formato).nome}
        </span>
        <span className="mt-2 block">
          <span className={`selo ${e.cor}`}>{e.nome}</span>
        </span>
      </span>
    </Link>
  );
}

/** Linha do dia: imagem maior, começo da legenda e o andamento dos passos. */
export function LinhaPost({ p, agoraMs }: { p: PostCartao; agoraMs: number }) {
  const feitos = p.passos.filter((x) => x.feito).length;
  return (
    <Link href={`/conteudo/posts/${p.id}`} className="caixa caixa-viva flex gap-4 overflow-hidden p-3.5 sm:gap-5">
      <Miniatura midias={p.midias} className="aspect-[4/5] w-[92px] shrink-0 rounded-[12px] sm:w-[132px]" />
      <span className="flex min-w-0 flex-1 flex-col py-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="num text-[20px] font-medium leading-none">{horaDe(p.publicarEm) || "—"}</span>
          <SeloRede id={p.rede} />
          <SeloEstado p={p} agoraMs={agoraMs} />
          {p.aprovadoEm && p.status !== "APROVADO" && <span className="selo selo-ok">aprovado por você</span>}
        </span>
        <span className="display mt-2 block text-[16.5px] leading-snug">{p.titulo}</span>
        <span className="mt-0.5 block text-[12.5px] text-tinta-3">{[p.marca, rede(p.rede).nome, formato(p.formato).nome, p.responsavel].filter(Boolean).join(" · ")}</span>
        {p.legenda && <span className="mt-2 line-clamp-2 text-[13.5px] leading-snug text-tinta-2 sm:line-clamp-3">{p.legenda}</span>}
        {!!p.passos.length && (
          <span className="mt-auto flex items-center gap-2.5 pt-3">
            <span className="h-1.5 w-[110px] overflow-hidden rounded-full bg-rebaixo">
              <span className="block h-full rounded-full bg-acao" style={{ width: `${(feitos / p.passos.length) * 100}%` }} />
            </span>
            <span className="num text-[12px] text-tinta-3">
              {feitos} de {p.passos.length} passos
            </span>
          </span>
        )}
      </span>
    </Link>
  );
}

/** O caminho do post, com a etapa atual marcada. */
export function Caminho({ status, aprovado }: { status: string; aprovado: boolean }) {
  const i = ETAPAS_POST.findIndex((e) => e.id === status);
  return (
    <ol className="flex flex-wrap gap-x-1 gap-y-2" aria-label="Etapas do post">
      {ETAPAS_POST.map((e, n) => {
        // Sem a sua aprovação, revisar e aprovar ficam em aberto mesmo que o post já tenha andado.
        const pulou = !aprovado && n < i && (e.id === "REVISAR" || e.id === "APROVADO");
        const feito = !pulou && (n < i || status === "POSTADO");
        return (
          <li key={e.id} aria-current={n === i ? "step" : undefined} className={`flex items-center gap-1.5 text-[12.5px] ${n === i ? "font-semibold text-tinta" : feito ? "text-tinta-2" : "text-tinta-3"}`}>
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${feito ? "bg-acao text-acao-texto" : n === i ? "border-2 border-acao" : pulou ? "border border-dashed border-linha-forte" : "border border-linha-forte"}`} aria-hidden>
              {feito ? "✓" : pulou ? "–" : ""}
            </span>
            {pulou ? (e.id === "APROVADO" ? "Sem a sua aprovação" : "Revisão pulada") : e.nome}
            {n < ETAPAS_POST.length - 1 && <span aria-hidden className="mx-1 h-px w-4 bg-linha-forte" />}
          </li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------ formulários

function Lista({ id, itens }: { id: string; itens: { valor: string; nome?: string }[] }) {
  return (
    <datalist id={id}>
      {itens.map((x) => (
        <option key={x.valor} value={x.valor}>
          {x.nome}
        </option>
      ))}
    </datalist>
  );
}

export type PostForm = { id: string; titulo: string; marca: string; rede: string; conta: string | null; formato: string; legenda: string | null; observacoes: string | null; tema: string | null; publicarEm: Date | null; responsavel: string | null; ideiaId: string | null };

export function FormPost({ p, op, ideia, diaInicial }: { p?: PostForm; op: OpcoesConteudo; ideia?: { id: string; titulo: string; descricao: string | null; marca: string | null; rede: string | null; formato: string | null; tema: string | null; responsavel: string | null }; diaInicial?: string }) {
  const k = p?.id ?? "novo";
  return (
    <Form acao={p ? editarPost.bind(null, p.id) : novoPost} fecharAoSalvar={!!p} className="flex flex-col gap-4">
      <Campo rotulo="Título (só para você achar)">
        <input name="titulo" className="campo" defaultValue={p?.titulo ?? ideia?.titulo} required maxLength={160} placeholder="5 sinais de que a planilha já não dá conta" />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Marca">
          <input name="marca" list={`marcas-${k}`} className="campo" defaultValue={p?.marca ?? ideia?.marca ?? op.marcas[0]} required maxLength={40} autoComplete="off" />
          <Lista id={`marcas-${k}`} itens={op.marcas.map((valor) => ({ valor }))} />
        </Campo>
        <Campo rotulo="Conta (@)">
          <input name="conta" className="campo" defaultValue={p?.conta ?? ""} maxLength={80} placeholder="@suamarca" />
        </Campo>
        <Campo rotulo="Rede">
          <select name="rede" className="campo" defaultValue={p?.rede ?? ideia?.rede ?? "INSTAGRAM"}>
            {REDES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Formato">
          <select name="formato" className="campo" defaultValue={p?.formato ?? ideia?.formato ?? "CARROSSEL"}>
            {FORMATOS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Dia">
          <input name="dia" type="date" className="campo num" defaultValue={p ? (p.publicarEm ? isoDia(p.publicarEm) : "") : (diaInicial ?? "")} />
        </Campo>
        <Campo rotulo="Hora">
          <input name="hora" type="time" className="campo num" defaultValue={p?.publicarEm ? horaDe(p.publicarEm) : "12:00"} />
        </Campo>
      </div>
      {!p && (
        <Campo rotulo="Etapa">
          <select name="status" className="campo" defaultValue="RASCUNHO">
            {STATUS_POST.filter((s) => s.id !== "CANCELADO" && s.id !== "FALHOU").map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <Campo rotulo="Legenda">
        <textarea name="legenda" rows={8} className="campo" defaultValue={p?.legenda ?? ""} maxLength={6000} />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Responsável">
          <input name="responsavel" list={`resp-${k}`} className="campo" defaultValue={p?.responsavel ?? ideia?.responsavel ?? ""} maxLength={60} autoComplete="off" />
          <Lista id={`resp-${k}`} itens={op.responsaveis.map((r) => ({ valor: r.nome, nome: r.tipo }))} />
        </Campo>
        <Campo rotulo="Tema">
          <input name="tema" className="campo" defaultValue={p?.tema ?? ideia?.tema ?? ""} maxLength={120} />
        </Campo>
      </div>
      <Campo rotulo="Roteiro e recados" dica="Roteiro, créditos, comentário fixado, o que conferir antes de postar.">
        <textarea name="observacoes" rows={4} className="campo" defaultValue={p?.observacoes ?? ideia?.descricao ?? ""} />
      </Campo>
      <input type="hidden" name="ideiaId" value={p?.ideiaId ?? ideia?.id ?? ""} />
      <Enviar className="btn btn-acao btn-lg">{p ? "Salvar" : "Criar post"}</Enviar>
    </Form>
  );
}

export function FormAjuste({ id }: { id: string }) {
  return (
    <Form acao={ajustarPost.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="O que precisa mudar" dica="Vira anotação no post e uma demanda de prioridade alta para quem fez.">
        <textarea name="texto" rows={5} className="campo" required maxLength={3000} placeholder="Trocar a capa: o texto está pequeno no celular." />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">Pedir ajuste</Enviar>
    </Form>
  );
}

export function FormPostado({ id, link }: { id: string; link: string | null }) {
  return (
    <Form acao={confirmarPostado.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="Link da publicação (opcional)">
        <input name="link" type="url" className="campo" defaultValue={link ?? ""} placeholder="https://www.instagram.com/p/…" maxLength={500} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">Marcar como postado</Enviar>
    </Form>
  );
}

export function FormNumeros({ id, atual }: { id: string; atual?: (Record<string, unknown> & { investido?: number | null }) | null }) {
  return (
    <Form acao={salvarNumeros.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="Dia" dica="Os números são o total do post até esse dia.">
        <input name="dia" type="date" className="campo num" defaultValue={isoDia()} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        {CAMPOS_NUMERO.map((c) => (
          <Campo key={c.id} rotulo={c.nome}>
            <input name={c.id} className="campo num" inputMode="numeric" defaultValue={(atual?.[c.id] as number | null | undefined) ?? ""} />
          </Campo>
        ))}
        <Campo rotulo="Investido (R$)" dica="Se impulsionou.">
          <input name="investido" className="campo num" inputMode="decimal" defaultValue={reaisParaCampo(atual?.investido)} />
        </Campo>
      </div>
      <Enviar className="btn btn-acao btn-lg">Salvar números</Enviar>
    </Form>
  );
}

export type IdeiaForm = { id: string; titulo: string; descricao: string | null; marca: string | null; rede: string | null; formato: string | null; tema: string | null; fonteRef: string | null; responsavel: string | null };

export function FormIdeia({ i, op, children }: { i?: IdeiaForm; op: OpcoesConteudo; children?: React.ReactNode }) {
  const k = i?.id ?? "nova";
  return (
    <Form acao={i ? editarIdeia.bind(null, i.id) : novaIdeia} fecharAoSalvar={!!i} limparAoSalvar={!i} className="flex flex-col gap-4">
      <Campo rotulo="Ideia">
        <input name="titulo" className="campo" defaultValue={i?.titulo} required maxLength={200} />
      </Campo>
      <Campo rotulo="Detalhes">
        <textarea name="descricao" rows={5} className="campo" defaultValue={i?.descricao ?? ""} placeholder="Gancho, exemplos, o que não pode faltar…" />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Marca">
          <input name="marca" list={`im-${k}`} className="campo" defaultValue={i?.marca ?? ""} maxLength={40} autoComplete="off" />
          <Lista id={`im-${k}`} itens={op.marcas.map((valor) => ({ valor }))} />
        </Campo>
        <Campo rotulo="Quem produz">
          <input name="responsavel" list={`ir-${k}`} className="campo" defaultValue={i?.responsavel ?? ""} maxLength={60} autoComplete="off" />
          <Lista id={`ir-${k}`} itens={op.responsaveis.map((r) => ({ valor: r.nome, nome: r.tipo }))} />
        </Campo>
        <Campo rotulo="Rede">
          <select name="rede" className="campo" defaultValue={i?.rede ?? ""}>
            <option value="">A definir</option>
            {REDES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Formato">
          <select name="formato" className="campo" defaultValue={i?.formato ?? ""}>
            <option value="">A definir</option>
            {FORMATOS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Tema">
          <input name="tema" className="campo" defaultValue={i?.tema ?? ""} maxLength={120} />
        </Campo>
        <Campo rotulo="De onde veio">
          <input name="fonteRef" className="campo" defaultValue={i?.fonteRef ?? ""} maxLength={500} placeholder="Nota do Obsidian, link…" />
        </Campo>
      </div>
      {i && (
        <Campo rotulo="Anotar no histórico">
          <textarea name="nota" rows={2} className="campo" />
        </Campo>
      )}
      <Enviar className="btn btn-acao btn-lg">{i ? "Salvar" : "Guardar ideia"}</Enviar>
      {children}
    </Form>
  );
}

export function FormVariasIdeias({ op }: { op: OpcoesConteudo }) {
  return (
    <Form acao={variasIdeias} limparAoSalvar className="flex flex-col gap-4">
      <Campo rotulo="Uma ideia por linha">
        <textarea name="linhas" rows={10} className="campo" required placeholder={"5 erros no formulário do site\nComo respondo cliente no WhatsApp com IA"} />
      </Campo>
      <Campo rotulo="Marca (vale para todas)">
        <input name="marca" list="vm" className="campo" maxLength={40} autoComplete="off" />
        <Lista id="vm" itens={op.marcas.map((valor) => ({ valor }))} />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">Guardar todas</Enviar>
    </Form>
  );
}
