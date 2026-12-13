import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireViewer, upsertUser } from "./lib/auth";

export const store = mutation({
  args: {},
  handler: async (ctx) => {
    await upsertUser(ctx, await requireViewer(ctx));
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    return { id: viewer.id, name: viewer.name, isAdmin: viewer.isAdmin };
  },
});

export const lenders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").collect();
    const counts = new Map<string, number>();
    for (const t of tools) counts.set(t.ownerId, (counts.get(t.ownerId) ?? 0) + 1);
    const users = await ctx.db.query("users").collect();
    return users
      .filter((u) => counts.has(u.subject))
      .map((u) => ({ subject: u.subject, name: u.name, trusted: u.trusted, listings: counts.get(u.subject)! }));
  },
});

export const setTrusted = mutation({
  args: { subject: v.string(), trusted: v.boolean() },
  handler: async (ctx, { subject, trusted }) => {
    await requireAdmin(ctx);
    const user = await ctx.db
      .query("users")
      .withIndex("by_subject", (q) => q.eq("subject", subject))
      .unique();
    if (!user) throw new ConvexError("Lender not found");
    await ctx.db.patch(user._id, { trusted });
  },
});
