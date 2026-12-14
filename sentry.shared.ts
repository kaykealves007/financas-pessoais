import type { ErrorEvent } from "@sentry/nextjs";

/** Não manda cookies, cabeçalhos nem dados digitados para o Sentry */
export function scrub(event: ErrorEvent) {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
  }
  if (event.user) event.user = { id: event.user.id };
  return event;
}

export const sentryOptions = {
  tracesSampleRate: 0.1,
  sendDefaultPii: false,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  beforeSend: scrub,
};
