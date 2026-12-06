"use client";

import { useEffect } from "react";
import { LineIcon } from "@/components/ui/LineIcon";

export type AdminToastKind = "success" | "warning" | "error";

export default function AdminToast({ message, kind, onDismiss, onRetry }: {
  message: string;
  kind: AdminToastKind;
  onDismiss: () => void;
  onRetry?: () => void;
}) {
  useEffect(() => {
    if (message.includes("Temporary password:")) return;
    const timeout = window.setTimeout(onDismiss, kind === "success" ? 5000 : 8000);
    return () => window.clearTimeout(timeout);
  }, [kind, message, onDismiss]);

  return <div className={`admin-toast admin-toast-${kind}`} role={kind === "error" ? "alert" : "status"} aria-live={kind === "error" ? "assertive" : "polite"}>
    <span className="admin-toast-icon" aria-hidden="true">{kind === "success" ? "✓" : kind === "warning" ? "!" : "×"}</span>
    <p>{message}</p>
    {onRetry && <button type="button" className="admin-toast-retry" onClick={onRetry}>Retry</button>}
    <button type="button" className="admin-toast-close" onClick={onDismiss} aria-label="Dismiss message"><LineIcon name="close" size={15} /></button>
  </div>;
}
