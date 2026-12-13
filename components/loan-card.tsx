"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ErrorText, Rows } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";
import { formatDay, formatRange } from "@/lib/format";
import { useSubmit } from "@/lib/hooks";
import { timeAgo } from "@/lib/time";

export type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];
type Viewer = "borrower" | "lender" | "admin";

function StatusBadge({ loan, as }: { loan: Loan; as: Viewer }) {
  if (loan.overdue) return <span className="badge badge-danger">Overdue</span>;
  switch (loan.status) {
    case "pending": return <span className="badge badge-warn">{as === "lender" ? "Needs your response" : "Waiting for approval"}</span>;
    case "approved": return <span className="badge badge-success">On loan</span>;
    case "declined": return <span className="badge">Declined</span>;
    case "returned": return <span className="badge">Returned</span>;
  }
}

const ACTIVITY: Record<string, string> = {
  status_notification: "Status email",
  overdue_reminder: "Overdue reminder",
};

export function LoanCard({ loan, as }: { loan: Loan; as: Viewer }) {
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, busy, error } = useSubmit();
  const { label, days } = formatRange(loan.startDate, loan.endDate);

  return (
    <li className="px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{loan.toolName}</h3>
          <p className="text-sm text-muted">
            {as === "borrower" && <>From {loan.lenderName}{loan.lenderTrusted && " · Trusted lender"}</>}
            {as === "lender" && <>Requested by {loan.borrowerName}</>}
            {as === "admin" && <>{loan.lenderName} → {loan.borrowerName}</>}
            {" · "}{label} · {days} day{days === 1 ? "" : "s"}
          </p>
        </div>
        <StatusBadge loan={loan} as={as} />
      </div>

      {as === "borrower" && loan.status === "pending" && <p className="mt-3 text-sm text-muted">{loan.lenderName} has been emailed. You&apos;ll hear back by email too.</p>}
      {loan.overdue && as !== "admin" && (
        <p className="mt-3 text-sm text-danger">
          Due back {formatDay(loan.endDate)}. {as === "borrower" ? "Please return it and let the owner know." : "The borrower gets a daily reminder until you mark it returned."}
        </p>
      )}

      {as === "lender" && loan.status === "pending" && (
        <div className="mt-4 flex gap-2">
          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(() => respond({ loanId: loan.id, decision: "approved" }), "Approved. The borrower was notified.")}>Approve</button>
          <button className="btn btn-sm" disabled={busy} onClick={() => run(() => respond({ loanId: loan.id, decision: "declined" }), "Declined. The borrower was notified.")}>Decline</button>
        </div>
      )}
      {as === "lender" && loan.status === "approved" && (
        <button className="btn btn-sm mt-4" disabled={busy} onClick={() => run(() => markReturned({ loanId: loan.id }), "Marked as returned")}>Mark as returned</button>
      )}
      {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}

      {loan.activity.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-xs text-muted">
          {loan.activity.map((a, i) => (
            <li key={i} className={a.status === "failed" ? "text-danger" : ""}>
              {ACTIVITY[a.kind]} {a.status === "sent" ? "sent" : "failed to send"} · {timeAgo(a.at)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function LoanList({ loans, as }: { loans: Loan[]; as: Viewer }) {
  const groups = [
    { title: as === "lender" ? "Needs your response" : as === "borrower" ? "Waiting for approval" : "Pending", items: loans.filter((l) => l.status === "pending") },
    { title: "On loan", items: loans.filter((l) => l.status === "approved") },
    { title: "History", items: loans.filter((l) => l.status === "declined" || l.status === "returned") },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="space-y-10">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="mb-3 text-sm font-medium text-muted">{g.title} ({g.items.length})</h2>
          <Rows>{g.items.map((l) => <LoanCard key={l.id} loan={l} as={as} />)}</Rows>
        </section>
      ))}
    </div>
  );
}
