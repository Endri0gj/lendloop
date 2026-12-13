"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { EmptyState, Rows } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";

export function PublicTools() {
  const tools = useQuery(api.tools.listPublic);
  const [category, setCategory] = useState("");

  if (tools === undefined) {
    return <div className="divide-y divide-line border border-line" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="skeleton m-4 h-5 w-1/3" />)}</div>;
  }
  if (tools.length === 0) {
    return <EmptyState title="Nothing is available right now">Sign in and list the first tool on your street.</EmptyState>;
  }

  const categories = [...new Set(tools.map((t) => t.category))].sort();
  const shown = category ? tools.filter((t) => t.category === category) : tools;

  return (
    <>
      {categories.length > 1 && (
        <div role="group" aria-label="Filter by category" className="mb-5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
          <button className="chip" aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
          {categories.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
      )}
      <Rows>
        {shown.map((t) => (
          <li key={t.id} className="flex items-baseline justify-between gap-4 px-5 py-4">
            <p className="font-medium">{t.name}</p>
            <p className="text-sm capitalize text-muted">{t.category}</p>
          </li>
        ))}
      </Rows>
    </>
  );
}
