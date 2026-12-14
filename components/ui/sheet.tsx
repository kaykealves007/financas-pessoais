"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;

/** Painel que sobe de baixo no celular e vira janela centralizada no computador */
function SheetContent({ className, children, ...props }: React.ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] data-[state=open]:animate-[fade_.2s]" />
      <SheetPrimitive.Content
        className={cn(
          "sheet fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[30px] bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] outline-none",
          "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[30px]",
          "dark:bg-[#12161d]",
          className,
        )}
        {...props}
      >
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-[#d7dbe1] md:hidden" />
        {children}
        <SheetPrimitive.Close className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-xl text-sub hover:bg-black/5 dark:hover:bg-white/10" aria-label="Fechar">
          <X size={20} />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title className={cn("n mb-3 text-lg font-extrabold", className)} {...props} />;
}
function SheetDescription({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return <SheetPrimitive.Description className={cn("sr-only", className)} {...props} />;
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetTitle, SheetDescription };
