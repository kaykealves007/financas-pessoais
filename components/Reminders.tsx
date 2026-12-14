"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Copy } from "lucide-react";
import { isIos, isStandalone } from "@/components/Pwa";

/** Copia um texto (ex.: link da agenda) */
export function CopyButton({ text, label = "Copiar link" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn-soft"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        } catch {
          prompt("Copie o link:", text);
        }
      }}
    >
      {ok ? <Check size={14} /> : <Copy size={14} />} {ok ? "Copiado" : label}
    </button>
  );
}

type Perm = "unsupported" | "ios-browser" | NotificationPermission;

function currentPerm(): Perm {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return isIos() && !isStandalone() ? "ios-browser" : "unsupported";
  }
  return Notification.permission;
}

/** Liga os avisos de vencimento neste aparelho */
export function NotifyToggle() {
  const [perm, setPerm] = useState<Perm | null>(null);
  useEffect(() => setPerm(currentPerm()), []);
  if (perm === null) return null;

  if (perm === "granted")
    return <p className="pos flex items-center gap-2 text-sm font-medium"><Bell size={16} /> Avisos ligados neste aparelho.</p>;
  if (perm === "denied")
    return (
      <p className="muted flex items-start gap-2 text-sm">
        <BellOff size={16} className="mt-0.5 shrink-0" /> Os avisos foram bloqueados. Libere nas configurações do navegador (permissões do site → Notificações).
      </p>
    );
  if (perm === "ios-browser")
    return <p className="muted text-sm">No iPhone, os avisos funcionam com o app instalado: vá em <b>Mais → Instale o app</b> e ative por aqui depois.</p>;
  if (perm === "unsupported") return <p className="muted text-sm">Este navegador não mostra avisos. Use a agenda abaixo.</p>;

  return (
    <button
      type="button"
      className="btn-dark"
      onClick={async () => {
        const r = await Notification.requestPermission();
        setPerm(r);
        if (r === "granted") {
          const reg = await navigator.serviceWorker.ready;
          reg.showNotification("Avisos ligados", {
            body: "Quando você abrir o app, avisaremos das contas perto de vencer.",
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag: "avisos-ligados",
          });
        }
      }}
    >
      <Bell size={16} /> Ativar avisos neste aparelho
    </button>
  );
}

export type DueNotice = { label: string; date: string; value: number; when: string };

/**
 * Ao abrir o app, mostra uma notificação com o que vence logo (uma vez por dia).
 * Só funciona se o usuário já tiver ligado os avisos em Ajustes.
 */
export function ReminderNotifier({ items, today }: { items: DueNotice[]; today: string }) {
  useEffect(() => {
    if (!items.length || !("Notification" in window) || Notification.permission !== "granted") return;
    if (!("serviceWorker" in navigator)) return;
    const key = `avisos-${today}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    const fmt = (v: number) => Math.abs(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const body = items.slice(0, 4).map((i) => `${i.when}: ${i.label} ${fmt(i.value)}`).join("\n") + (items.length > 4 ? `\n+ ${items.length - 4} outros` : "");
    navigator.serviceWorker.ready
      .then((reg) =>
        reg.showNotification(items.length === 1 ? "1 conta perto de vencer" : `${items.length} contas perto de vencer`, {
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: `vencimentos-${today}`,
          data: { url: "/lancamentos?st=pendente" },
        }),
      )
      .then(() => {
        try {
          localStorage.setItem(key, "1");
        } catch {}
      })
      .catch(() => {});
  }, [items, today]);
  return null;
}
