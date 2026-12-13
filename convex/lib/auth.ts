import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

export type Viewer = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
};

// the role comes from the Clerk token (public metadata), so users can't set it themselves
export async function requireViewer(ctx: Ctx): Promise<Viewer> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  return {
    id: identity.subject,
    name: identity.name?.trim() || `Neighbor ${identity.subject.slice(-4)}`,
    email: identity.email ?? "",
    isAdmin: identity.role === "admin",
  };
}

export async function requireAdmin(ctx: Ctx): Promise<Viewer> {
  const viewer = await requireViewer(ctx);
  if (!viewer.isAdmin) throw new ConvexError("Admin only");
  return viewer;
}

export async function upsertUser(ctx: MutationCtx, viewer: Viewer) {
  const existing = await ctx.db
    .query("users")
    .withIndex("by_subject", (q) => q.eq("subject", viewer.id))
    .unique();
  if (!existing) {
    await ctx.db.insert("users", {
      subject: viewer.id,
      name: viewer.name,
      email: viewer.email,
      trusted: false,
    });
  } else if (existing.name !== viewer.name || existing.email !== viewer.email) {
    await ctx.db.patch(existing._id, { name: viewer.name, email: viewer.email });
  }
}

export async function getUser(ctx: Ctx, subject: string) {
  return ctx.db
    .query("users")
    .withIndex("by_subject", (q) => q.eq("subject", subject))
    .unique();
}
