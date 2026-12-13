import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { today } from "./lib/validation";

const MAX_ATTEMPTS = 5;
const eventValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export const record = internalMutation({
  args: {
    key: v.string(),
    kind: v.union(v.literal("status_notification"), v.literal("overdue_reminder"), v.literal("workflow_failure")),
    loanId: v.optional(v.id("loans")),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("automationEvents").withIndex("by_key", (q) => q.eq("key", args.key)).unique();
    const row = { ...args, detail: args.detail?.slice(0, 500), at: Date.now() };
    if (!existing) {
      await ctx.db.insert("automationEvents", row);
      return { duplicate: false };
    }
    if (existing.status === "failed" && args.status === "sent") {
      await ctx.db.patch(existing._id, row);
      return { duplicate: false };
    }
    return { duplicate: true };
  },
});

export const payloadFor = internalQuery({
  args: { loanId: v.id("loans"), event: eventValidator },
  handler: async (ctx, { loanId, event }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const recipientId = event === "requested" ? loan.lenderId : loan.borrowerId;
    const otherId = event === "requested" ? loan.borrowerId : loan.lenderId;
    const [recipient, other] = await Promise.all(
      [recipientId, otherId].map((id) =>
        ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", id)).unique(),
      ),
    );
    if (!recipient?.email) return null;
    return {
      eventId: `notify:${loanId}:${event}`,
      event,
      tool: loan.toolName,
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipient: { name: recipient.name, email: recipient.email },
      otherParty: other?.name ?? "A neighbor",
    };
  },
});

async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const notify = internalAction({
  args: { loanId: v.id("loans"), event: eventValidator, attempt: v.number() },
  handler: async (ctx, { loanId, event, attempt }): Promise<void> => {
    const payload = await ctx.runQuery(internal.automation.payloadFor, { loanId, event });
    if (!payload) return;

    const fail = async (detail: string): Promise<void> => {
      console.error(`n8n notify failed (attempt ${attempt}): ${detail}`);
      if (attempt < MAX_ATTEMPTS) {
        const delayMs = 30_000 * 2 ** (attempt - 1);
        await ctx.scheduler.runAfter(delayMs, internal.automation.notify, { loanId, event, attempt: attempt + 1 });
      } else {
        await ctx.runMutation(internal.automation.record, {
          key: payload.eventId, kind: "status_notification", loanId, status: "failed", detail,
        });
      }
    };

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) return fail("N8N_WEBHOOK_URL / N8N_WEBHOOK_SECRET not configured");

    const body = JSON.stringify(payload);
    const timestamp = Date.now().toString();
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": `sha256=${await sign(secret, `${timestamp}.${body}`)}`,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return fail(`n8n responded ${res.status}`);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "network error");
    }
    await ctx.runMutation(internal.automation.record, {
      key: payload.eventId, kind: "status_notification", loanId, status: "sent",
    });
  },
});

export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = today();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", now))
      .collect();
    const out = [];
    for (const loan of loans) {
      const reminderKey = `reminder:${loan._id}:${now}`;
      const done = await ctx.db.query("automationEvents").withIndex("by_key", (q) => q.eq("key", reminderKey)).unique();
      if (done?.status === "sent") continue;
      const borrower = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", loan.borrowerId)).unique();
      if (!borrower?.email) continue;
      out.push({
        loanId: loan._id,
        reminderKey,
        tool: loan.toolName,
        endDate: loan.endDate,
        daysOverdue: Math.round((Date.parse(now) - Date.parse(loan.endDate)) / 86_400_000),
        borrower: { name: borrower.name, email: borrower.email },
      });
    }
    return out;
  },
});

export const recentFailures = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("automationEvents").order("desc").take(100);
    return rows
      .filter((r) => r.status === "failed")
      .slice(0, 20)
      .map((r) => ({ id: r._id, kind: r.kind, detail: r.detail ?? "", at: r.at }));
  },
});
