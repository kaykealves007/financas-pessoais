"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="card mx-auto mt-10 max-w-md text-center">
      <p className="font-semibold">Algo deu errado</p>
      <p className="muted mt-1 text-sm">{error.message || "Tente novamente."}</p>
      <button onClick={reset} className="btn mt-4">Tentar de novo</button>
    </div>
  );
}
