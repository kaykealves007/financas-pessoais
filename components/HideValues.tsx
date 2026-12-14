"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Olho que embaça todos os valores em reais (útil em público) */
export function HideValues() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      const on = localStorage.getItem("ocultar-valores") === "1";
      setHidden(on);
      document.documentElement.classList.toggle("hide-values", on);
    } catch {}
  }, []);
  function toggle() {
    const on = !hidden;
    setHidden(on);
    document.documentElement.classList.toggle("hide-values", on);
    try { localStorage.setItem("ocultar-valores", on ? "1" : "0"); } catch {}
  }
  return (
    <Button variant="outline" size="icon" onClick={toggle} aria-label={hidden ? "Mostrar valores" : "Esconder valores"} aria-pressed={hidden}>
      {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
    </Button>
  );
}
