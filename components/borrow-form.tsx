"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { ErrorText } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatRange } from "@/lib/format";
import { useSubmit } from "@/lib/hooks";

export function BorrowForm({ toolId, ownerName, onDone }: { toolId: Id<"tools">; ownerName: string; onDone: () => void }) {
  const request = useMutation(api.loans.request);
  const { run, busy, error } = useSubmit();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [start, setStart] = useState(todayIso);
  const [end, setEnd] = useState(todayIso);
  const valid = end >= start;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(async () => { await request({ toolId, startDate: start, endDate: end }); return true; }, `Request sent. ${ownerName} will get an email.`);
    if (ok) onDone();
  }

  return (
    <form onSubmit={submit} className="mt-5 border border-line bg-surface-2 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`s-${toolId}`}>Borrow from</label>
          <input id={`s-${toolId}`} type="date" className="input" required min={todayIso} value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value); }} />
        </div>
        <div>
          <label className="label" htmlFor={`e-${toolId}`}>Return by</label>
          <input id={`e-${toolId}`} type="date" className="input" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      {valid && <p className="hint">{formatRange(start, end).days} day{formatRange(start, end).days === 1 ? "" : "s"}. {ownerName} approves or declines.</p>}
      {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}
      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary btn-sm" disabled={busy || !valid}>{busy ? "Sending…" : "Send request"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
