import { ok, rota } from "@/lib/api";
import { atencaoConteudo, desempenho, marcasUsadas } from "@/lib/conteudo";
import { ETAPAS_POST, FONTES, FORA_DO_CAMINHO, FORMATOS, MARCAS_CONTEUDO, PASSOS_PADRAO, REDES, STATUS_IDEIA } from "@/lib/conteudo-tipos";

export const dynamic = "force-dynamic";

const nomes = (l: readonly { id: string; nome: string }[]) => l.map(({ id, nome }) => ({ id, nome }));

/** Os valores aceitos, o que pede atenção e os posts com melhor resultado. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const [atencao, marcas, d] = await Promise.all([atencaoConteudo(), marcasUsadas(), desempenho({ marca: u.get("marca"), rede: u.get("rede"), dias: Math.min(Number(u.get("dias")) || 90, 365) })]);
  return ok({
    atencao,
    marcas,
    marcasSugeridas: MARCAS_CONTEUDO,
    redes: nomes(REDES),
    formatos: nomes(FORMATOS),
    etapasPost: nomes([...ETAPAS_POST, ...FORA_DO_CAMINHO]),
    etapasIdeia: nomes(STATUS_IDEIA),
    fontes: nomes(FONTES),
    passosPadrao: PASSOS_PADRAO,
    desempenho: d.linhas
      .sort((a, b) => (b.n.visualizacoes ?? 0) - (a.n.visualizacoes ?? 0))
      .slice(0, 30)
      .map((x) => ({ id: x.post.id, titulo: x.post.titulo, marca: x.post.marca, rede: x.post.rede, formato: x.post.formato, tema: x.post.tema, link: x.post.link, numeros: x.n, interacoes: x.inter, engajamento: x.taxa, vezesAMedia: x.contraMedia })),
    semNumeros: d.semNumeros.map((p) => ({ id: p.id, titulo: p.titulo, rede: p.rede, postadoEm: p.postadoEm })),
  });
});
