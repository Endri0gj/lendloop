import { httpRouter } from "convex/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

const http = httpRouter();

// constant-time compare
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

function authorized(req: Request) {
  const token = process.env.N8N_API_TOKEN;
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return Boolean(token) && safeEqual(given, token!);
}

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    if (!authorized(req)) return json({ error: "unauthorized" }, 401);
    return json({ loans: await ctx.runQuery(internal.automation.overdueLoans, {}) });
  }),
});

http.route({
  path: "/n8n/reminder-result",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    if (!authorized(req)) return json({ error: "unauthorized" }, 401);
    const body = await req.json().catch(() => null);
    const loanId = typeof body?.loanId === "string" ? body.loanId : "";
    const key = typeof body?.reminderKey === "string" ? body.reminderKey : "";
    if (!/^reminder:[A-Za-z0-9]+:\d{4}-\d{2}-\d{2}$/.test(key) || !key.includes(loanId) || !["sent", "failed"].includes(body?.status)) {
      return json({ error: "invalid body" }, 400);
    }
    try {
      const result = await ctx.runMutation(internal.automation.record, {
        key,
        kind: "overdue_reminder",
        loanId: loanId as Id<"loans">,
        status: body.status,
        detail: typeof body.detail === "string" ? body.detail : undefined,
      });
      return json(result);
    } catch {
      return json({ error: "unknown loan" }, 400);
    }
  }),
});

http.route({
  path: "/n8n/failure",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    if (!authorized(req)) return json({ error: "unauthorized" }, 401);
    const body = await req.json().catch(() => null);
    if (typeof body?.executionId !== "string") return json({ error: "invalid body" }, 400);
    const result = await ctx.runMutation(internal.automation.record, {
      key: `failure:${body.executionId}`,
      kind: "workflow_failure",
      status: "failed",
      detail: `${String(body.workflow ?? "workflow")}: ${String(body.message ?? "unknown error")}`,
    });
    return json(result);
  }),
});

export default http;
