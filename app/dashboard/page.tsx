"use client";

import { useMutation, useQuery } from "convex/react";
import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorText, ListSkeleton, PageHeader, Rows } from "@/components/page-ui";
import { ToolRow } from "@/components/tool-row";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/convex/lib/constants";
import { useSubmit } from "@/lib/hooks";

export default function BrowsePage() {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const tools = useQuery(api.tools.list, category ? { category } : {});
  const remove = useMutation(api.tools.remove);
  const { run, error } = useSubmit();

  const q = query.trim().toLowerCase();
  const shown = tools?.filter((t) => !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));

  return (
    <>
      <PageHeader
        title="Browse tools"
        description="Borrow from your neighbors, or list something of your own."
        action={<Link href="/dashboard/listings" className="btn btn-primary">List a tool</Link>}
      />

      <div className="mb-6 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" aria-label="Search tools" placeholder="Search by name or description" className="input pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div role="group" aria-label="Filter by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <button className="chip" aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
          {CATEGORIES.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
      </div>

      {error && <div className="mb-3"><ErrorText>{error}</ErrorText></div>}

      {shown === undefined ? <ListSkeleton />
        : shown.length === 0 ? (
          <EmptyState
            title={tools?.length ? "No tools match your search" : "No tools here yet"}
            action={tools?.length ? <button className="btn" onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</button> : <Link href="/dashboard/listings" className="btn btn-primary">List the first tool</Link>}
          >
            {tools?.length ? "Try a different word or category." : category ? "Nothing is listed in this category. Be the first to share something." : "Be the first to share something with your neighbors."}
          </EmptyState>
        ) : (
          <Rows label="Tools">
            {shown.map((t) => <ToolRow key={t.id} tool={t} onRemove={() => run(() => remove({ toolId: t.id }), `Removed "${t.name}"`)} />)}
          </Rows>
        )}
    </>
  );
}
