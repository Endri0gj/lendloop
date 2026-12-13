"use client";

import { useMutation, useQuery } from "convex/react";
import { LoanList } from "@/components/loan-card";
import { EmptyState, ErrorText, ListSkeleton, PageHeader, Rows } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";
import { useSubmit } from "@/lib/hooks";
import { timeAgo } from "@/lib/time";

export default function AdminPage() {
  const me = useQuery(api.users.me);
  if (me === undefined) return <ListSkeleton />;
  if (!me.isAdmin) return <EmptyState title="Admins only">You don&apos;t have access to this page.</EmptyState>;
  return <AdminPanel />;
}

function AdminPanel() {
  const loans = useQuery(api.loans.adminAll);
  const lenders = useQuery(api.users.lenders);
  const failures = useQuery(api.automation.recentFailures);
  const setTrusted = useMutation(api.users.setTrusted);
  const { run, error } = useSubmit();

  return (
    <div className="space-y-12">
      <PageHeader title="Admin" description="Automations, lenders and every loan in the neighborhood." />

      <section aria-labelledby="automation">
        <h2 id="automation" className="mb-3 text-sm font-medium text-muted">Automation health</h2>
        {failures === undefined ? <div className="skeleton h-14" /> : failures.length === 0 ? (
          <p className="border border-line px-5 py-4">All notifications and reminders are going out.</p>
        ) : (
          <Rows label="Automation failures">
            {failures.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
                <span className="badge badge-danger">{f.kind.replace("_", " ")}</span>
                <span className="min-w-0 flex-1 break-words">{f.detail}</span>
                <span className="text-xs text-muted">{timeAgo(f.at)}</span>
              </li>
            ))}
          </Rows>
        )}
      </section>

      <section aria-labelledby="lenders">
        <h2 id="lenders" className="mb-3 text-sm font-medium text-muted">Lenders</h2>
        {error && <div className="mb-3"><ErrorText>{error}</ErrorText></div>}
        {lenders === undefined ? <div className="skeleton h-14" /> : lenders.length === 0 ? <p className="text-muted">No one has listed a tool yet.</p> : (
          <Rows label="Lenders">
            {lenders.map((l) => (
              <li key={l.subject} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="flex items-center gap-2 font-medium">{l.name}{l.trusted && <span className="badge badge-success">Trusted lender</span>}</p>
                  <p className="text-sm text-muted">{l.listings} listing{l.listings === 1 ? "" : "s"}</p>
                </div>
                <button className="btn btn-sm" onClick={() => run(() => setTrusted({ subject: l.subject, trusted: !l.trusted }), l.trusted ? "Removed Trusted Lender badge" : "Marked as Trusted Lender")}>
                  {l.trusted ? "Remove trusted status" : "Mark as Trusted Lender"}
                </button>
              </li>
            ))}
          </Rows>
        )}
        <p className="hint">To remove a listing, open it on the Browse page.</p>
      </section>

      <section aria-labelledby="loans">
        <h2 id="loans" className="mb-3 text-sm font-medium text-muted">All loans</h2>
        {loans === undefined ? <ListSkeleton rows={2} /> : loans.length === 0 ? <p className="text-muted">No loans yet.</p> : <LoanList loans={loans} as="admin" />}
      </section>
    </div>
  );
}
