"use client";

import { useState } from "react";
import { BorrowForm } from "@/components/borrow-form";
import { ConfirmButton } from "@/components/confirm-button";
import type { Id } from "@/convex/_generated/dataModel";

export type BrowseTool = {
  id: Id<"tools">; name: string; category: string; condition: string; description: string;
  ownerName: string; ownerTrusted: boolean; isMine: boolean; available: boolean; awaitingApproval: boolean; canRemove: boolean;
};

export function ToolRow({ tool: t, onRemove }: { tool: BrowseTool; onRemove: () => void }) {
  const [borrowing, setBorrowing] = useState(false);

  return (
    <li className="px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="font-semibold">{t.name}</h3>
          <p className="text-sm capitalize text-muted">{t.category} · {t.condition}</p>
          <p className="mt-2 text-sm">{t.description}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span data-testid="owner-name">{t.isMine ? "Your listing" : t.ownerName}</span>
            {t.ownerTrusted && <span className="badge badge-success">Trusted lender</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className={`flex items-center gap-2 text-sm ${t.available ? "text-ok" : "text-muted"}`}>
            <span className={`size-2 ${t.available ? "bg-ok" : "bg-muted"}`} aria-hidden />
            {t.available ? "Available" : "On loan"}
          </span>
          {t.awaitingApproval && <span className="badge badge-warn">Waiting for approval</span>}
          {!t.isMine && t.available && !t.awaitingApproval && !borrowing && <button className="btn btn-sm btn-primary" onClick={() => setBorrowing(true)}>Request to borrow</button>}
          {!t.isMine && t.canRemove && <ConfirmButton onConfirm={onRemove} confirmLabel="Confirm remove">Remove</ConfirmButton>}
        </div>
      </div>
      {borrowing && !t.awaitingApproval && <BorrowForm toolId={t.id} ownerName={t.ownerName} onDone={() => setBorrowing(false)} />}
    </li>
  );
}
