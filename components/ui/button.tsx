"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold transition outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25 active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-emerald-500 text-[#04281c] hover:bg-emerald-400",
        dark: "bg-ink text-white hover:bg-ink-2 dark:bg-white dark:text-ink dark:hover:bg-slate-200",
        outline: "border border-line bg-white text-ink hover:bg-mist dark:border-slate-700 dark:bg-[#12161d] dark:text-slate-100 dark:hover:bg-[#1a2029]",
        ghost: "text-sub hover:bg-black/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white",
        destructive: "bg-rose-600 text-white hover:bg-rose-500",
        soft: "bg-orange-100 text-orange-800 hover:bg-orange-200 dark:bg-orange-900/60 dark:text-orange-100",
      },
      size: {
        default: "h-12 rounded-2xl px-5 text-[15px]",
        sm: "h-9 rounded-full px-3.5 text-[13px]",
        xs: "h-7 rounded-full px-2.5 text-xs",
        lg: "h-14 rounded-2xl px-6 text-base",
        icon: "h-11 w-11 rounded-[14px]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  // Dentro de um formulário, o botão de envio se desativa enquanto salva (evita toque duplo)
  const { pending } = useFormStatus();
  const busy = !asChild && pending && (props.type ?? "submit") === "submit";
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }), busy && "cursor-wait opacity-60")}
      {...props}
      {...(busy ? { disabled: true, "aria-busy": true } : {})}
    />
  );
}

export { Button, buttonVariants };
