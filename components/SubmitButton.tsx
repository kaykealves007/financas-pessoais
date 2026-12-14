"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Texto mostrado enquanto o formulário é enviado (opcional) */
  pendingText?: React.ReactNode;
};

/**
 * Botão de envio que se desativa enquanto o formulário está sendo processado.
 * Evita toque duplo (ex.: cadastro repetido, lançamento salvo duas vezes).
 */
export function SubmitButton({ children, pendingText, className, disabled, ...rest }: Props) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(className, pending && "cursor-wait opacity-60")}
    >
      {pending && pendingText ? (
        <>
          <Loader2 size={16} className="animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
