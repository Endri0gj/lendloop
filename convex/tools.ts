import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { getUser, requireViewer, upsertUser } from "./lib/auth";
import { CATEGORIES, CONDITIONS } from "./lib/constants";
import { oneOf, text, today } from "./lib/validation";

const fields = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
};

function clean(a: { name: string; category: string; condition: string; description: string }) {
  return {
    name: text(a.name, "Name", 80),
    category: oneOf(a.category, CATEGORIES, "category"),
    condition: oneOf(a.condition, CONDITIONS, "condition"),
    description: text(a.description, "Description", 500),
  };
}

async function toolsOnLoan(ctx: QueryCtx) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_status_end", (q) => q.eq("status", "approved"))
    .collect(); // full scan, add an index later
  const now = today();
  return new Set(approved.filter((l) => l.startDate <= now).map((l) => l.toolId));
}

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const [tools, out] = await Promise.all([ctx.db.query("tools").collect(), toolsOnLoan(ctx)]);
    return tools
      .filter((t) => !out.has(t._id))
      .map((t) => ({ id: t._id, name: t.name, category: t.category }));
  },
});

export const list = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, { category }) => {
    const viewer = await requireViewer(ctx);
    const tools = category
      ? await ctx.db.query("tools").withIndex("by_category", (q) => q.eq("category", category)).collect()
      : await ctx.db.query("tools").collect();
    const out = await toolsOnLoan(ctx);
    const myLoans = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", viewer.id)).collect();
    const awaiting = new Set(myLoans.filter((l) => l.status === "pending").map((l) => l.toolId));
    return Promise.all(
      tools.map(async (t) => {
        const owner = await getUser(ctx, t.ownerId);
        return {
          id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          ownerName: owner?.name ?? "Neighbor",
          ownerTrusted: owner?.trusted ?? false,
          isMine: t.ownerId === viewer.id,
          available: !out.has(t._id),
          awaitingApproval: awaiting.has(t._id),
          canRemove: t.ownerId === viewer.id || viewer.isAdmin,
        };
      }),
    );
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const tools = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", viewer.id)).collect();
    const out = await toolsOnLoan(ctx);
    return tools.map((t) => ({
      id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      available: !out.has(t._id),
    }));
  },
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    await upsertUser(ctx, viewer);
    return ctx.db.insert("tools", { ownerId: viewer.id, ...clean(args) });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...fields },
  handler: async (ctx, { toolId, ...rest }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.ownerId !== viewer.id) throw new ConvexError("Listing not found");
    await ctx.db.patch(toolId, clean(rest));
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    // same error for missing and foreign ids
    if (!tool || (tool.ownerId !== viewer.id && !viewer.isAdmin)) {
      throw new ConvexError("Listing not found");
    }
    const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect();
    if (loans.some((l) => l.status === "approved")) {
      throw new ConvexError("This tool is on loan or reserved. Mark it returned first.");
    }
    for (const loan of loans.filter((l) => l.status === "pending")) {
      await ctx.db.patch(loan._id, { status: "declined" });
      await ctx.scheduler.runAfter(0, internal.automation.notify, {
        loanId: loan._id as Id<"loans">,
        event: "declined",
        attempt: 1,
      });
    }
    await ctx.db.delete(toolId);
  },
});
