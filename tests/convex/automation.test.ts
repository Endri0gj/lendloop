// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { borrower, drill, iso, lender, listTool, newBackend, type Backend } from "./helpers";

const TOKEN = "test-api-token";
const SECRET = "test-hmac-secret";

beforeEach(() => {
  process.env.N8N_API_TOKEN = TOKEN;
  process.env.N8N_WEBHOOK_SECRET = SECRET;
  process.env.N8N_WEBHOOK_URL = "https://n8n.test/webhook/lendloop-request-events";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const auth = { authorization: `Bearer ${TOKEN}` };
const post = (t: Backend, path: string, body: unknown, headers: Record<string, string> = auth) =>
  t.fetch(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

async function overdueLoan(t: Backend) {
  const toolId = await listTool(t, lender);
  await t.withIdentity(borrower).mutation(api.users.store, {});
  const loanId = await t.run((ctx) => ctx.db.insert("loans", {
    toolId, toolName: drill.name, lenderId: lender.subject, borrowerId: borrower.subject,
    startDate: iso(-10), endDate: iso(-5), status: "approved",
  }));
  return loanId;
}

describe("idempotent write-back ledger", () => {
  it("never duplicates a sent event, and lets a failed one be upgraded to sent", async () => {
    const t = newBackend();
    const base = { key: "reminder:x:2026-01-01", kind: "overdue_reminder" as const, status: "failed" as const };
    expect(await t.mutation(internal.automation.record, base)).toEqual({ duplicate: false });
    expect(await t.mutation(internal.automation.record, { ...base, status: "sent" })).toEqual({ duplicate: false });
    expect(await t.mutation(internal.automation.record, { ...base, status: "sent" })).toEqual({ duplicate: true });
    expect(await t.mutation(internal.automation.record, { ...base, status: "failed" })).toEqual({ duplicate: true });
    const rows = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
  });
});

describe("n8n HTTP endpoints", () => {
  it.each([
    ["no token", {}],
    ["wrong token", { authorization: "Bearer nope" }],
    ["empty bearer", { authorization: "Bearer " }],
  ])("rejects %s", async (_l, headers) => {
    const t = newBackend();
    expect((await t.fetch("/n8n/overdue-loans", { headers })).status).toBe(401);
    expect((await post(t, "/n8n/reminder-result", {}, headers)).status).toBe(401);
    expect((await post(t, "/n8n/failure", {}, headers)).status).toBe(401);
  });

  it("refuses every call when the server has no token configured", async () => {
    delete process.env.N8N_API_TOKEN;
    const t = newBackend();
    expect((await t.fetch("/n8n/overdue-loans", { headers: { authorization: "Bearer " } })).status).toBe(401);
  });

  it("returns overdue loans with just the fields the reminder needs", async () => {
    const t = newBackend();
    const loanId = await overdueLoan(t);
    const res = await t.fetch("/n8n/overdue-loans", { headers: auth });
    expect(res.status).toBe(200);
    const { loans } = await res.json();
    expect(loans).toHaveLength(1);
    expect(Object.keys(loans[0]).sort()).toEqual(["borrower", "daysOverdue", "endDate", "loanId", "reminderKey", "tool"]);
    expect(loans[0]).toMatchObject({ loanId, daysOverdue: 5, tool: drill.name, borrower: { name: "Bo Borrower", email: "bo@example.com" } });
  });

  it("does not list loans that are on time or already returned", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    await t.run(async (ctx) => {
      const row = { toolId, toolName: "x", lenderId: lender.subject, borrowerId: borrower.subject };
      await ctx.db.insert("loans", { ...row, startDate: iso(-1), endDate: iso(2), status: "approved" });
      await ctx.db.insert("loans", { ...row, startDate: iso(-9), endDate: iso(-5), status: "returned" });
    });
    expect((await (await t.fetch("/n8n/overdue-loans", { headers: auth })).json()).loans).toEqual([]);
  });

  it("is idempotent: a reminder written back once is not offered or recorded twice", async () => {
    const t = newBackend();
    const loanId = await overdueLoan(t);
    const [{ reminderKey }] = (await (await t.fetch("/n8n/overdue-loans", { headers: auth })).json()).loans;
    const body = { loanId, reminderKey, status: "sent" };

    expect(await (await post(t, "/n8n/reminder-result", body)).json()).toEqual({ duplicate: false });
    expect(await (await post(t, "/n8n/reminder-result", body)).json()).toEqual({ duplicate: true });
    expect(await t.run((ctx) => ctx.db.query("automationEvents").collect())).toHaveLength(1);
    expect((await (await t.fetch("/n8n/overdue-loans", { headers: auth })).json()).loans).toEqual([]);
  });

  it("keeps a failed reminder eligible for retry", async () => {
    const t = newBackend();
    const loanId = await overdueLoan(t);
    const [{ reminderKey }] = (await (await t.fetch("/n8n/overdue-loans", { headers: auth })).json()).loans;
    await post(t, "/n8n/reminder-result", { loanId, reminderKey, status: "failed", detail: "smtp down" });
    expect((await (await t.fetch("/n8n/overdue-loans", { headers: auth })).json()).loans).toHaveLength(1);
  });

  it.each([
    ["bad key format", { loanId: "abc", reminderKey: "nope", status: "sent" }],
    ["key for another loan", { loanId: "abc", reminderKey: "reminder:zzz:2026-01-01", status: "sent" }],
    ["bad status", { loanId: "abc", reminderKey: "reminder:abc:2026-01-01", status: "maybe" }],
    ["unknown loan id", { loanId: "abc", reminderKey: "reminder:abc:2026-01-01", status: "sent" }],
    ["no body", null],
  ])("answers 400 for %s", async (_l, body) => {
    const t = newBackend();
    expect((await post(t, "/n8n/reminder-result", body)).status).toBe(400);
  });

  it("records workflow failures once per execution, visible to admins", async () => {
    const t = newBackend();
    const body = { workflow: "LendLoop - Overdue reminders", executionId: "42", message: "boom" };
    expect(await (await post(t, "/n8n/failure", body)).json()).toEqual({ duplicate: false });
    expect(await (await post(t, "/n8n/failure", body)).json()).toEqual({ duplicate: true });
    const failures = await t.withIdentity({ subject: "a", role: "admin" }).query(api.automation.recentFailures, {});
    expect(failures).toHaveLength(1);
    expect(failures[0].detail).toContain("boom");
    expect((await post(t, "/n8n/failure", { message: "no id" })).status).toBe(400);
  });
});

describe("signed webhook to n8n", () => {
  async function requestedLoan(t: Backend) {
    const toolId = await listTool(t, lender);
    await t.withIdentity(borrower).mutation(api.users.store, {});
    const loanId = await t.withIdentity(borrower).mutation(api.loans.request, { toolId, startDate: iso(1), endDate: iso(2) });
    return loanId as Id<"loans">;
  }

  it("signs the exact body with HMAC-SHA256 over timestamp.body and sends only the minimal payload", async () => {
    const t = newBackend();
    const loanId = await requestedLoan(t);
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await t.action(internal.automation.notify, { loanId, event: "requested", attempt: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(process.env.N8N_WEBHOOK_URL);
    const ts = init.headers["x-lendloop-timestamp"];
    const expected = "sha256=" + createHmac("sha256", SECRET).update(`${ts}.${init.body}`).digest("hex");
    expect(init.headers["x-lendloop-signature"]).toBe(expected);

    const payload = JSON.parse(init.body);
    expect(Object.keys(payload).sort()).toEqual(["endDate", "event", "eventId", "otherParty", "recipient", "startDate", "tool"]);
    expect(payload.recipient).toEqual({ name: "Lee Lender", email: "lee@example.com" });
    expect(payload.otherParty).toBe("Bo Borrower");
    expect(JSON.stringify(payload)).not.toContain("user_");

    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(events).toMatchObject([{ key: `notify:${loanId}:requested`, status: "sent" }]);
  });

  it("notifies the borrower about approvals", async () => {
    const t = newBackend();
    const loanId = await requestedLoan(t);
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.automation.notify, { loanId, event: "approved", attempt: 1 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).recipient.email).toBe("bo@example.com");
  });

  it("retries with backoff instead of failing on the first error", async () => {
    const t = newBackend();
    const loanId = await requestedLoan(t);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("oops", { status: 500 })));
    await t.action(internal.automation.notify, { loanId, event: "requested", attempt: 1 });

    expect(await t.run((ctx) => ctx.db.query("automationEvents").collect())).toHaveLength(0);
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.at(-1)?.args[0]).toMatchObject({ attempt: 2, event: "requested" });
  });

  it("records a visible failure after the last attempt, and a network error counts too", async () => {
    const t = newBackend();
    const loanId = await requestedLoan(t);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    await t.action(internal.automation.notify, { loanId, event: "requested", attempt: 5 });
    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(events).toMatchObject([{ status: "failed", kind: "status_notification" }]);
    expect(events[0].detail).toContain("ECONNREFUSED");
  });

  it("fails visibly (not silently) when n8n is not configured", async () => {
    delete process.env.N8N_WEBHOOK_URL;
    const t = newBackend();
    const loanId = await requestedLoan(t);
    await t.action(internal.automation.notify, { loanId, event: "requested", attempt: 5 });
    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(events[0]).toMatchObject({ status: "failed" });
    expect(events[0].detail).toContain("not configured");
  });

  it("shows the delivery on the loan as recent activity, without leaking the error text", async () => {
    const t = newBackend();
    const loanId = await requestedLoan(t);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    await t.action(internal.automation.notify, { loanId, event: "requested", attempt: 1 });
    const [loan] = await t.withIdentity(borrower).query(api.loans.myRequests, {});
    expect(loan.activity).toHaveLength(1);
    expect(Object.keys(loan.activity[0]).sort()).toEqual(["at", "kind", "status"]);
  });
});
