"use client";

import { useEffect, useState } from "react";

/**
 * Botão de exclusão em dois toques: o primeiro pede confirmação, o segundo envia o formulário.
 * O botão é sempre type="button" (trocar para "submit" no meio do clique fazia o navegador
 * enviar já no primeiro toque); o envio é feito com requestSubmit no segundo toque.
 */
export function ConfirmButton({
  children,
  confirm = "Confirmar?",
  className = "btn-ghost",
  title,
}: {
  children: React.ReactNode;
  confirm?: string;
  className?: string;
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      className={armed ? `${className} !bg-rose-600 !text-white` : className}
      title={title}
      aria-label={armed ? confirm : title}
      onClick={(e) => {
        if (!armed) return setArmed(true);
        e.currentTarget.form?.requestSubmit();
      }}
    >
      {armed ? confirm : children}
    </button>
  );
}
