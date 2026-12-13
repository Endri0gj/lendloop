import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { admin, borrower, iso, lender, listTool, newBackend, rejectsWith, stranger, type Backend } from "./helpers";

afterEach(() => vi.useRealTimers());

const ask = (t: Backend, toolId: Id<"tools">, start = iso(1), end = iso(3), who = borrower) =>
  t.withIdentity(who).mutation(api.loans.request, { toolId, startDate: start, endDate: end });

describe("requesting", () => {
  it("creates a pending request and schedules a notification", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await ask(t, toolId);
    const [loan] = await t.withIdentity(borrower).query(api.loans.myRequests, {});
    expect(loan).toMatchObject({ status: "pending", toolName: "Cordless drill" });
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].args[0]).toMatchObject({ event: "requested", attempt: 1 });
  });

  it("requires sign-in", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await rejectsWith(t.mutation(api.loans.request, { toolId, startDate: iso(1), endDate: iso(2) }), "Sign in required");
  });

  it("rejects borrowing your own tool", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await rejectsWith(ask(t, toolId, iso(1), iso(2), lender), "your own tool");
  });

  it.each([
    ["a start date in the past", () => [iso(-1), iso(1)], "past"],
    ["an end before the start", () => [iso(3), iso(1)], "on or after"],
    ["a malformed date", () => ["2026-13-45", iso(1)], "valid date"],
  ])("rejects %s", async (_l, dates, message) => {
    const t = newBackend();
    const toolId = await listTool(t);
    const [s, e] = dates();
    await rejectsWith(ask(t, toolId, s, e), message);
  });

  it("blocks a second request while one is waiting for approval", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await ask(t, toolId);
    await rejectsWith(ask(t, toolId, iso(5), iso(6)), "already have a request waiting");
  });

  it("flags tools the viewer is awaiting approval for", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await ask(t, toolId);
    const [tool] = await t.withIdentity(borrower).query(api.tools.list, {});
    expect(tool.awaitingApproval).toBe(true);
    const [asOther] = await t.withIdentity(stranger).query(api.tools.list, {});
    expect(asOther.awaitingApproval).toBe(false);
  });
});

describe("responding", () => {
  async function pending() {
    const t = newBackend();
    const toolId = await listTool(t);
    const loanId = await ask(t, toolId);
    return { t, toolId, loanId };
  }

  it("lets the lender approve and the borrower see it", async () => {
    const { t, loanId } = await pending();
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "approved" });
    const [loan] = await t.withIdentity(borrower).query(api.loans.myRequests, {});
    expect(loan.status).toBe("approved");
  });

  it("lets the lender decline", async () => {
    const { t, loanId } = await pending();
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "declined" });
    const [loan] = await t.withIdentity(borrower).query(api.loans.myRequests, {});
    expect(loan.status).toBe("declined");
  });

  it("does not let the borrower, a stranger or an admin act on someone else's tool", async () => {
    const { t, loanId } = await pending();
    for (const who of [borrower, stranger, admin]) {
      await rejectsWith(t.withIdentity(who).mutation(api.loans.respond, { loanId, decision: "approved" }), "Request not found");
    }
  });

  it("only handles a request once", async () => {
    const { t, loanId } = await pending();
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "declined" });
    await rejectsWith(t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "approved" }), "already handled");
  });

  it("refuses to approve dates that overlap an approved loan", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    const first = await ask(t, toolId, iso(1), iso(5));
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId: first, decision: "approved" });
    await rejectsWith(ask(t, toolId, iso(3), iso(4), stranger), "isn't available");
    await ask(t, toolId, iso(6), iso(7), stranger);
  });

  it("re-checks overlap at approval time", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    const a = await ask(t, toolId, iso(1), iso(5));
    const b = await ask(t, toolId, iso(2), iso(4), stranger);
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId: a, decision: "approved" });
    await rejectsWith(t.withIdentity(lender).mutation(api.loans.respond, { loanId: b, decision: "approved" }), "overlap");
  });
});

describe("returning", () => {
  it("lets only the lender mark an approved loan returned", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    const loanId = await ask(t, toolId, iso(0), iso(2));
    await rejectsWith(t.withIdentity(lender).mutation(api.loans.markReturned, { loanId }), "Only approved");
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "approved" });
    for (const who of [borrower, stranger]) {
      await rejectsWith(t.withIdentity(who).mutation(api.loans.markReturned, { loanId }), "Request not found");
    }
    await t.withIdentity(lender).mutation(api.loans.markReturned, { loanId });
    const [loan] = await t.withIdentity(lender).query(api.loans.incoming, {});
    expect(loan.status).toBe("returned");
  });

  it("makes the tool available again once returned", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    const loanId = await ask(t, toolId, iso(0), iso(2));
    await t.withIdentity(lender).mutation(api.loans.respond, { loanId, decision: "approved" });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
    await t.withIdentity(lender).mutation(api.loans.markReturned, { loanId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(1);
  });
});

describe("views are scoped to the viewer", () => {
  it("shows each person only their own requests and incoming", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await ask(t, toolId);
    expect(await t.withIdentity(borrower).query(api.loans.myRequests, {})).toHaveLength(1);
    expect(await t.withIdentity(lender).query(api.loans.incoming, {})).toHaveLength(1);
    expect(await t.withIdentity(stranger).query(api.loans.myRequests, {})).toHaveLength(0);
    expect(await t.withIdentity(stranger).query(api.loans.incoming, {})).toHaveLength(0);
  });

  it("never exposes email addresses in loan views", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await ask(t, toolId);
    const json = JSON.stringify([
      await t.withIdentity(borrower).query(api.loans.myRequests, {}),
      await t.withIdentity(lender).query(api.loans.incoming, {}),
      await t.withIdentity(admin).query(api.loans.adminAll, {}),
    ]);
    expect(json).not.toContain("@example.com");
  });

  it("flags overdue approved loans", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await t.run((ctx) => ctx.db.insert("loans", {
      toolId, toolName: "Cordless drill", lenderId: lender.subject, borrowerId: borrower.subject,
      startDate: iso(-10), endDate: iso(-5), status: "approved",
    }));
    const [loan] = await t.withIdentity(borrower).query(api.loans.myRequests, {});
    expect(loan.overdue).toBe(true);
  });
});
