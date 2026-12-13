"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState, ErrorText, ListSkeleton, PageHeader, Rows } from "@/components/page-ui";
import { ToolForm } from "@/components/tool-form";
import { api } from "@/convex/_generated/api";
import { useSubmit } from "@/lib/hooks";

export default function ListingsPage() {
  const tools = useQuery(api.tools.mine);
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { run, error } = useSubmit();

  const add = <button className="btn btn-primary" onClick={() => setEditing("new")}>List a tool</button>;

  return (
    <>
      <PageHeader title="My listings" description="Tools you're willing to lend." action={editing === null && tools?.length ? add : undefined} />
      {editing === "new" && <div className="mb-6"><ToolForm onDone={() => setEditing(null)} /></div>}
      {error && <div className="mb-3"><ErrorText>{error}</ErrorText></div>}

      {tools === undefined ? <ListSkeleton />
        : tools.length === 0 && editing !== "new" ? (
          <EmptyState title="You haven't listed anything yet" action={add}>
            That drill you use twice a year could help a neighbor this weekend. Listings take a minute.
          </EmptyState>
        ) : tools.length > 0 && (
          <Rows label="My listings">
            {tools.map((t) =>
              editing === t.id ? (
                <li key={t.id} className="p-5"><ToolForm initial={t} onDone={() => setEditing(null)} /></li>
              ) : (
                <li key={t.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-5">
                  <div className="min-w-0 flex-1 basis-64">
                    <h3 className="font-semibold">{t.name}</h3>
                    <p className="text-sm capitalize text-muted">{t.category} · {t.condition}</p>
                    <p className="mt-2 text-sm">{t.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`flex items-center gap-2 text-sm ${t.available ? "text-ok" : "text-muted"}`}>
                      <span className={`size-2 ${t.available ? "bg-ok" : "bg-muted"}`} aria-hidden />
                      {t.available ? "Available" : "On loan"}
                    </span>
                    <button className="btn btn-sm" onClick={() => setEditing(t.id)}>Edit</button>
                    <ConfirmButton confirmLabel="Confirm delete" onConfirm={() => run(() => remove({ toolId: t.id }), `Deleted "${t.name}"`)}>Delete</ConfirmButton>
                  </div>
                </li>
              ),
            )}
          </Rows>
        )}
    </>
  );
}
