import * as Sentry from "@sentry/nextjs";

// Monitoramento de erros (Sentry). Sem SENTRY_DSN nas variáveis de ambiente, não faz nada.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

export const onRequestError = Sentry.captureRequestError;
