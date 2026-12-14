"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn("grid auto-cols-fr grid-flow-col gap-1.5 rounded-2xl bg-[#e9ecf0] p-1.5 dark:bg-[#12161d]", className)} {...props} />;
}
function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "h-10 rounded-xl text-sm font-semibold text-sub transition outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25",
        "data-[state=active]:bg-white data-[state=active]:text-ink data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#232b36] dark:data-[state=active]:text-white",
        className,
      )}
      {...props}
    />
  );
}
function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("up mt-4 outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
