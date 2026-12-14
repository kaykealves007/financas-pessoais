"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" className="btn-soft" onClick={() => window.print()}>
      <Printer size={14} /> PDF
    </button>
  );
}
