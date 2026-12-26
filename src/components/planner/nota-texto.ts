/**
 * O texto da nota é guardado simples: **negrito**, "- " lista, "[ ] " e "[x] "
 * caixa de marcar. Aqui ele vira HTML para o editor e volta.
 */

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const linha = (t: string) => escapar(t).replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "<b>$1</b>") || "<br>";

export function paraHtml(texto: string): string {
  if (!texto) return "";
  let html = "";
  let lista: "" | "ul" | "tk" = "";
  for (const l of texto.split("\n")) {
    const caixa = l.match(/^\s*(?:- )?\[([ xX])\] ?(.*)$/);
    const item = caixa ? null : l.match(/^\s*- (.*)$/);
    const tipo = caixa ? "tk" : item ? "ul" : "";
    if (tipo !== lista) html += `${lista ? "</ul>" : ""}${tipo ? (tipo === "tk" ? '<ul class="tk">' : "<ul>") : ""}`;
    lista = tipo;
    if (caixa) html += `<li${caixa[1] === " " ? "" : ' data-ok=""'}>${linha(caixa[2])}</li>`;
    else if (item) html += `<li>${linha(item[1])}</li>`;
    else html += `<p>${linha(l)}</p>`;
  }
  return html + (lista ? "</ul>" : "");
}

const BLOCO = /^(P|DIV|UL|OL|LI|H[1-6]|BLOCKQUOTE)$/;
const ehNegrito = (e: HTMLElement) => /^(B|STRONG)$/.test(e.tagName) || /^(bold|[6-9]00)$/.test(e.style.fontWeight);

function corrido(no: Node): string {
  if (no.nodeType === Node.TEXT_NODE) return (no.textContent ?? "").replace(/ /g, " ");
  if (!(no instanceof HTMLElement)) return "";
  if (no.tagName === "BR") return "\n";
  const t = [...no.childNodes].map(corrido).join("");
  if (!ehNegrito(no)) return t;
  return t
    .split("\n")
    .map((p) => p.replace(/^(\s*)(.*?)(\s*)$/, (_, a: string, m: string, z: string) => (m ? `${a}**${m}**${z}` : a + z)))
    .join("\n");
}

export function paraTexto(raiz: HTMLElement): string {
  const saida: string[] = [];
  let solto = "";
  const soltar = () => {
    if (solto) saida.push(solto.replace(/\n$/, ""));
    solto = "";
  };
  const andar = (pai: HTMLElement) => {
    for (const no of pai.childNodes) {
      if (!(no instanceof HTMLElement) || !BLOCO.test(no.tagName)) {
        solto += corrido(no);
        continue;
      }
      soltar();
      if (no.tagName === "UL" || no.tagName === "OL") {
        const caixas = no.classList.contains("tk");
        for (const li of no.children) {
          if (!(li instanceof HTMLElement)) continue;
          const dentro = [...li.querySelectorAll("ul,ol")] as HTMLElement[];
          const t = [...li.childNodes].filter((n) => !dentro.includes(n as HTMLElement)).map(corrido).join("").replace(/\n+/g, " ").trim();
          saida.push(`${caixas ? (li.hasAttribute("data-ok") ? "[x]" : "[ ]") : "-"} ${t}`);
          dentro.forEach((d) => {
            const caixa = document.createElement("div");
            caixa.append(d.cloneNode(true));
            andar(caixa);
          });
        }
      } else if ([...no.children].some((c) => BLOCO.test(c.tagName))) {
        andar(no);
        soltar();
      } else saida.push([...no.childNodes].map(corrido).join("").replace(/\n$/, ""));
    }
  };
  andar(raiz);
  soltar();
  return saida.join("\n").replace(/\n+$/, "");
}
