"use client";

import { useEffect, useState } from "react";
import { Check, Download, Share, X } from "lucide-react";
import { isIos, isStandalone } from "@/components/Pwa";

const DISMISS_KEY = "instalar-app-dispensado";

/**
 * Convite para instalar o app na tela inicial.
 * variant "banner": aparece no Início e pode ser dispensado.
 * variant "card": sempre visível (página Mais), mostra também quando já está instalado.
 */
export function InstallApp({ variant = "card" }: { variant?: "banner" | "card" }) {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [ios, setIos] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIos());
    setCanPrompt(!!window.__installPrompt);
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {}
    setReady(true);
    const on = () => setCanPrompt(!!window.__installPrompt);
    const done = () => setInstalled(true);
    window.addEventListener("pwa-installable", on);
    window.addEventListener("pwa-installed", done);
    return () => {
      window.removeEventListener("pwa-installable", on);
      window.removeEventListener("pwa-installed", done);
    };
  }, []);

  if (!ready) return null;
  if (variant === "banner" && (installed || dismissed || (!canPrompt && !ios))) return null;

  async function install() {
    const ev = window.__installPrompt;
    if (!ev) return;
    await ev.prompt();
    const choice = await ev.userChoice;
    window.__installPrompt = null;
    setCanPrompt(false);
    if (choice.outcome === "accepted") setInstalled(true);
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  }

  if (installed)
    return (
      <div className="card flex items-center gap-3 text-sm">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Check size={18} /></span>
        <p className="font-medium">App instalado neste aparelho.</p>
      </div>
    );

  return (
    <div className="card relative flex items-start gap-3">
      <img src="/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Instale o app no celular</p>
        {canPrompt ? (
          <>
            <p className="muted mt-0.5 text-sm">Ícone na tela inicial, abre em tela cheia e mais rápido.</p>
            <button type="button" onClick={install} className="btn mt-3 !h-10 !px-4 !text-sm"><Download size={16} /> Instalar</button>
          </>
        ) : ios ? (
          <p className="muted mt-0.5 text-sm">
            No Safari, toque em <Share size={14} className="inline -mt-1" aria-label="Compartilhar" /> <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.
          </p>
        ) : (
          <p className="muted mt-0.5 text-sm">No menu do navegador (⋮), toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>
        )}
      </div>
      {variant === "banner" && (
        <button type="button" onClick={dismiss} className="icon-btn -mr-1 -mt-1 !h-8 !w-8" aria-label="Dispensar"><X size={16} /></button>
      )}
    </div>
  );
}
