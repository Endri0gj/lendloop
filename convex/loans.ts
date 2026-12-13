import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getUser, requireAdmin, requireViewer, upsertUser } from "./lib/auth";
import { isoDate, overlaps, today } from "./lib/validation";

type LoanEvent = "requested" | "approved" | "declined" | "returned";

const notify = (ctx: MutationCtx, loanId: Id<"loans">, event: LoanEvent) =>
  ctx.scheduler.runAfter(0, internal.automation.notify, { loanId, event, attempt: 1 });

async function hasConflict(ctx: MutationCtx, toolId: Id<"tools">, start: string, end: string, ignore?: Id<"loans">) {
  const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect();
  const now = today();
  return loans.some(
    (l) =>
      l._id !== ignore &&
      l.status === "approved" &&
      (l.endDate < now || overlaps(start, end, l.startDate, l.endDate)),
  );
}

async function ownLoan(ctx: MutationCtx, loanId: Id<"loans">, lenderId: string) {
  const loan = await ctx.db.get(loanId);
  if (!loan || loan.lenderId !== lenderId) throw new ConvexError("Request not found");
  return loan;
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const start = isoDate(args.startDate, "Start date");
    const end = isoDate(args.endDate, "End date");
    if (start < today()) throw new ConvexError("Start date can't be in the past");
    if (end < start) throw new ConvexError("End date must be on or after the start date");

    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new ConvexError("Listing not found");
    if (tool.ownerId === viewer.id) throw new ConvexError("You can't borrow your own tool");
    const mine = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", viewer.id)).collect();
    if (mine.some((l) => l.toolId === tool._id && l.status === "pending")) {
      throw new ConvexError("You already have a request waiting for approval for this tool");
    }
    if (await hasConflict(ctx, tool._id, start, end)) {
      throw new ConvexError("The tool isn't available for those dates");
    }

    await upsertUser(ctx, viewer);
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      toolName: tool.name,
      lenderId: tool.ownerId,
      borrowerId: viewer.id,
      startDate: start,
      endDate: end,
      status: "pending",
    });
    await notify(ctx, loanId, "requested");
    return loanId;
  },
});

export const respond = mutation({
  args: { loanId: v.id("loans"), decision: v.union(v.literal("approved"), v.literal("declined")) },
  handler: async (ctx, { loanId, decision }) => {
    const viewer = await requireViewer(ctx);
    const loan = await ownLoan(ctx, loanId, viewer.id);
    if (loan.status !== "pending") throw new ConvexError("This request was already handled");
    if (decision === "approved" && (await hasConflict(ctx, loan.toolId, loan.startDate, loan.endDate, loan._id))) {
      throw new ConvexError("Those dates now overlap another approved loan");
    }
    await ctx.db.patch(loanId, { status: decision });
    await notify(ctx, loanId, decision);
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const viewer = await requireViewer(ctx);
    const loan = await ownLoan(ctx, loanId, viewer.id);
    if (loan.status !== "approved") throw new ConvexError("Only approved loans can be returned");
    await ctx.db.patch(loanId, { status: "returned" });
    await notify(ctx, loanId, "returned");
  },
});

async function toView(ctx: QueryCtx, loan: Doc<"loans">, now: string) {
  const [lender, borrower, events] = await Promise.all([
    getUser(ctx, loan.lenderId),
    getUser(ctx, loan.borrowerId),
    ctx.db.query("automationEvents").withIndex("by_loan", (q) => q.eq("loanId", loan._id)).collect(),
  ]);
  return {
    id: loan._id,
    toolName: loan.toolName,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < now,
    lenderName: lender?.name ?? "Neighbor",
    lenderTrusted: lender?.trusted ?? false,
    borrowerName: borrower?.name ?? "Neighbor",
    activity: events
      .map((e) => ({ kind: e.kind, status: e.status, at: e.at }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 3),
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", viewer.id)).order("desc").collect();
    const now = today();
    return Promise.all(loans.map((l) => toView(ctx, l, now)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", viewer.id)).order("desc").collect();
    const now = today();
    return Promise.all(loans.map((l) => toView(ctx, l, now)));
  },
});

export const adminAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    const now = today();
    return Promise.all(loans.map((l) => toView(ctx, l, now)));
  },
});
