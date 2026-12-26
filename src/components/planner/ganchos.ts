"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { agoraSP } from "@/lib/planner-tipos";

/** A pessoa pediu menos movimento no sistema? */
export function useMenosMovimento() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/** A aba está à mostra? (nuvens, estrelas e relógio param quando não está) */
export function useAbaVisivel() {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("visibilitychange", cb);
      return () => document.removeEventListener("visibilitychange", cb);
    },
    () => document.visibilityState === "visible",
    () => true,
  );
}

/** Hora de São Paulo, atualizada a cada `ms` (só com a aba à mostra). Começa com o valor do servidor. */
export function useAgora(inicial: { iso: string; minutos: number; segundos: number; hora: number }, ms = 1000) {
  const [agora, setAgora] = useState(inicial);
  const visivel = useAbaVisivel();
  useEffect(() => {
    if (!visivel) return;
    setAgora(agoraSP());
    const t = setInterval(() => setAgora(agoraSP()), ms);
    return () => clearInterval(t);
  }, [ms, visivel]);
  return agora;
}

/** Atalhos não valem dentro de campo de texto. */
export function emCampo(e: KeyboardEvent | React.KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}
