"use client";

import { useEffect, useState, type ReactNode } from "react";

export function ConfirmButton({ children, confirmLabel = "Click to confirm", onConfirm, className = "btn btn-sm btn-danger", disabled }: {
  children: ReactNode; confirmLabel?: string; onConfirm: () => void; className?: string; disabled?: boolean;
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
      disabled={disabled}
      className={`${className} ${armed ? "!border-danger !bg-(--danger-soft)" : ""}`}
      onBlur={() => setArmed(false)}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
