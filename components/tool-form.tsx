"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { ErrorText } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS } from "@/convex/lib/constants";
import { useSubmit } from "@/lib/hooks";

type Initial = { id: Id<"tools">; name: string; category: string; condition: string; description: string };

export function ToolForm({ initial, onDone }: { initial?: Initial; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { run, busy, error } = useSubmit();
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    category: initial?.category ?? CATEGORIES[0],
    condition: initial?.condition ?? CONDITIONS[1],
    description: initial?.description ?? "",
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(async () => {
      if (initial) await update({ toolId: initial.id, ...form });
      else await create(form);
      return true;
    }, initial ? "Listing updated" : "Tool listed. Neighbors can now see it.");
    if (ok) onDone();
  }

  return (
    <form onSubmit={submit} className="grid gap-5 border border-line p-5 sm:grid-cols-2">
      <h2 className="font-semibold sm:col-span-2">{initial ? "Edit listing" : "List a tool"}</h2>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="name">Name</label>
        <input id="name" className="input" required maxLength={80} value={form.name} onChange={set("name")} placeholder="Cordless drill" autoFocus />
      </div>
      <div>
        <label className="label" htmlFor="category">Category</label>
        <select id="category" className="input capitalize" value={form.category} onChange={set("category")}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="condition">Condition</label>
        <select id="condition" className="input capitalize" value={form.condition} onChange={set("condition")}>
          {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="description">Short description</label>
        <textarea id="description" className="input" required maxLength={500} rows={3} value={form.description} onChange={set("description")} placeholder="What it's good for, what's included, anything to know before borrowing." />
        <p className="hint">{form.description.length}/500</p>
      </div>
      {error && <div className="sm:col-span-2"><ErrorText>{error}</ErrorText></div>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save changes" : "List tool"}</button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
