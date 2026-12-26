"use client";

import { useEffect } from "react";

/**
 * Foco nas janelas (role=dialog + aria-modal=true), para todas de uma vez:
 * - ao abrir, o foco entra na janela (se ela mesma não pôs em algum campo);
 * - Tab e Shift+Tab giram dentro da janela de cima, sem ir para a página de trás;
 * - ao fechar, o foco volta ao botão (ou campo) que estava em foco antes de abrir.
 * Vale para N, ⌘K, Nova meta, Respirar, Revisão, Rotina, Fechar o dia, menu do celular,
 * as janelas da Saúde e do Quadro e a tela cheia do Quadro.
 */
const SELETOR_MODAL = '[role="dialog"][aria-modal="true"]';
const FOCAVEIS =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])';

function visivel(el: Element) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest("[inert]")) return false;
  const st = getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none" && el.getClientRects().length > 0;
}

function modais(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(SELETOR_MODAL)).filter(visivel);
}

function focaveis(raiz: HTMLElement): HTMLElement[] {
  return Array.from(raiz.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((el) => visivel(el) && el.tabIndex >= 0);
}

function focarDentro(raiz: HTMLElement) {
  const ativo = document.activeElement;
  if (ativo && raiz.contains(ativo)) return;
  const primeiro = focaveis(raiz)[0];
  if (primeiro) primeiro.focus();
  else {
    if (!raiz.hasAttribute("tabindex")) raiz.setAttribute("tabindex", "-1");
    raiz.focus();
  }
}

export function GuardaFoco() {
  useEffect(() => {
    let ultimoFora: HTMLElement | null = document.activeElement instanceof HTMLElement && !document.activeElement.closest(SELETOR_MODAL) ? document.activeElement : null;
    const pilha: (HTMLElement | null)[] = [];
    let abertos = 0;
    let quadro = 0;

    const aoFocar = (e: FocusEvent) => {
      const t = e.target;
      if (t instanceof HTMLElement && t !== document.body && !t.closest(SELETOR_MODAL)) ultimoFora = t;
    };

    const conferir = () => {
      quadro = 0;
      const lista = modais();
      const n = lista.length;
      if (n > abertos) {
        for (let i = abertos; i < n; i++) pilha.push(i === 0 ? ultimoFora : (document.activeElement as HTMLElement | null));
        focarDentro(lista[n - 1]);
      } else if (n < abertos) {
        let volta: HTMLElement | null = null;
        for (let i = n; i < abertos; i++) volta = pilha.pop() ?? volta;
        const ativo = document.activeElement;
        const perdido = !ativo || ativo === document.body || !ativo.isConnected;
        if (n > 0) {
          if (perdido || !lista[n - 1].contains(ativo)) focarDentro(lista[n - 1]);
        } else if (perdido && volta && volta.isConnected) {
          volta.focus();
        }
      }
      abertos = n;
    };
    const agendar = () => {
      if (!quadro) quadro = window.requestAnimationFrame(conferir);
    };

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.defaultPrevented) return;
      const lista = modais();
      const topo = lista[lista.length - 1];
      if (!topo) return;
      const itens = focaveis(topo);
      if (!itens.length) {
        e.preventDefault();
        focarDentro(topo);
        return;
      }
      const ativo = document.activeElement as HTMLElement | null;
      const i = ativo ? itens.indexOf(ativo) : -1;
      const fora = !ativo || !topo.contains(ativo);
      if (e.shiftKey && (fora || i <= 0)) {
        e.preventDefault();
        itens[itens.length - 1].focus();
      } else if (!e.shiftKey && (fora || i === itens.length - 1)) {
        e.preventDefault();
        itens[0].focus();
      }
    };

    const obs = new MutationObserver(agendar);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal", "role", "class", "hidden"] });
    document.addEventListener("focusin", aoFocar, true);
    document.addEventListener("keydown", aoTeclar, true);
    conferir();
    return () => {
      obs.disconnect();
      if (quadro) window.cancelAnimationFrame(quadro);
      document.removeEventListener("focusin", aoFocar, true);
      document.removeEventListener("keydown", aoTeclar, true);
    };
  }, []);
  return null;
}
