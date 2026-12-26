"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Janela de uma página (no padrão do Nova meta): véu, Esc e clique fora
 * fecham sem salvar; no celular vira folha de baixo.
 */
export function Janela({ titulo, sub, fechar, children, rodape, largura = 620 }: { titulo: ReactNode; sub?: ReactNode; fechar: () => void; children: ReactNode; rodape?: (sair: () => void) => ReactNode; largura?: number }) {
  const [saindo, setSaindo] = useState(false);
  const [montado, setMontado] = useState(false);
  const uid = useId().replace(/:/g, "");
  const sair = () => {
    setSaindo(true);
    window.setTimeout(fechar, 120);
  };
  useEffect(() => {
    setMontado(true);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        sair();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  if (!montado) return null;
  return createPortal(
    <div
      className={`pl-veu alto ${saindo ? "sai" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) sair();
      }}
    >
      <div className="pl-pal pl-pal-meta" style={{ width: largura }} role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`}>
        <div className="pl-pm-h">
          <div>
            <div id={`${uid}-t`} className="pl-serif" style={{ fontSize: 30, lineHeight: 1.1 }}>
              {titulo}
            </div>
            {sub && <div className="pl-muted" style={{ fontSize: 13.5, marginTop: 4 }}>{sub}</div>}
          </div>
          <button type="button" className="pl-icob2" onClick={sair} aria-label="Fechar">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        <div className="pl-pm-b">{children}</div>
        {rodape && <div className="pl-pm-f">{rodape(sair)}</div>}
      </div>
    </div>,
    document.body,
  );
}
