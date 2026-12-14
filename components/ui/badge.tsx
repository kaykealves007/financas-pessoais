import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap", {
  variants: {
    variant: {
      default: "bg-mist text-sub dark:bg-white/10 dark:text-slate-300",
      success: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
      warning: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
      danger: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
      dark: "bg-ink text-white dark:bg-white dark:text-ink",
    },
  },
  defaultVariants: { variant: "default" },
});

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
