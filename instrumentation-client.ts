import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./sentry.shared";

// Erros no navegador/celular. Sem NEXT_PUBLIC_SENTRY_DSN, não faz nada.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({ dsn, ...sentryOptions });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
