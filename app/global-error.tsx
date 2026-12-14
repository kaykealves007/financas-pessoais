"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Erro que derrubou a página inteira: registra no Sentry e oferece recarregar */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, background: "#f4f5f7", color: "#0e1116" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 22 }}>Algo deu errado</h1>
          <p style={{ color: "#5b6472" }}>O erro foi registrado. Tente de novo.</p>
          <button onClick={() => location.reload()} style={{ marginTop: 12, height: 48, padding: "0 20px", borderRadius: 16, border: 0, background: "#10b981", color: "#04281c", fontWeight: 700, fontSize: 15 }}>
            Recarregar
          </button>
        </div>
      </body>
    </html>
  );
}
