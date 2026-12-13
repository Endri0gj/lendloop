import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { convexSiteUrl, MAILPIT_URL, n8nEnv, N8N_URL } from "./env";

const WEBHOOK = `${N8N_URL}/webhook/lendloop-request-events`;
const secret = n8nEnv.LENDLOOP_WEBHOOK_SECRET;

const payload = (id: string) => ({
  eventId: `notify:e2e-${id}:requested`, event: "requested", tool: "E2E Hedge trimmer",
  startDate: "2030-01-01", endDate: "2030-01-02", recipient: { name: "E2E Lender", email: "e2e-lender@example.com" }, otherParty: "E2E Borrower",
});

function sign(body: string, ts = Date.now().toString(), key = secret!) {
  return { "x-lendloop-timestamp": ts, "x-lendloop-signature": "sha256=" + createHmac("sha256", key).update(`${ts}.${body}`).digest("hex") };
}
const send = (request: APIRequestContext, body: string, headers: Record<string, string>) =>
  request.post(WEBHOOK, { data: body, headers: { "content-type": "application/json", ...headers } });

test.describe("Convex HTTP endpoints used by n8n", () => {
  test.skip(!convexSiteUrl, "NEXT_PUBLIC_CONVEX_URL is not set");

  for (const [method, path] of [["GET", "/n8n/overdue-loans"], ["POST", "/n8n/reminder-result"], ["POST", "/n8n/failure"]] as const) {
    test(`${method} ${path} rejects calls without the bearer token`, async ({ request }) => {
      const res = await request.fetch(convexSiteUrl + path, { method, data: method === "POST" ? {} : undefined });
      expect(res.status()).toBe(401);
      const wrong = await request.fetch(convexSiteUrl + path, { method, headers: { authorization: "Bearer wrong" }, data: method === "POST" ? {} : undefined });
      expect(wrong.status()).toBe(401);
    });
  }
});

test.describe("n8n request-notification workflow", () => {
  test.beforeAll(async ({ request }) => {
    const up = await request.get(`${N8N_URL}/healthz`, { timeout: 3000 }).then((r) => r.ok()).catch(() => false);
    test.skip(!up, "n8n is not running (docker compose up -d)");
    test.skip(!secret, ".env.n8n has no LENDLOOP_WEBHOOK_SECRET");
  });
  test.beforeEach(async ({ request }) => {
    await request.delete(`${MAILPIT_URL}/api/v1/messages`).catch(() => {});
  });

  test("accepts a correctly signed payload and emails the right person", async ({ request }) => {
    const body = JSON.stringify(payload(`${Date.now()}`));
    const res = await send(request, body, sign(body));
    expect(res.status()).toBe(200);

    await expect.poll(async () => (await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json()).total).toBe(1);
    const { messages } = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json();
    expect(messages[0].To[0].Address).toBe("e2e-lender@example.com");
    expect(messages[0].Subject).toBe("New request for your E2E Hedge trimmer");

    const full = await (await request.get(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`)).json();
    expect(full.Text).toContain("E2E Borrower");
    expect(full.Text).toContain("2030-01-01");
  });

  const bad: [string, (body: string) => Record<string, string>][] = [
    ["no signature headers", () => ({})],
    ["a wrong signature", () => ({ "x-lendloop-timestamp": `${Date.now()}`, "x-lendloop-signature": "sha256=" + "0".repeat(64) })],
    ["a signature made with the wrong secret", (b) => sign(b, undefined, "not-the-secret")],
    ["a stale timestamp (replay)", (b) => sign(b, `${Date.now() - 10 * 60_000}`)],
  ];
  for (const [label, headers] of bad) {
    test(`rejects ${label} with 401 and sends no email`, async ({ request }) => {
      const body = JSON.stringify(payload(`bad-${Date.now()}`));
      expect((await send(request, body, headers(body))).status()).toBe(401);
      await new Promise((r) => setTimeout(r, 1500));
      expect((await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json()).total).toBe(0);
    });
  }

  test("rejects a body tampered with after signing", async ({ request }) => {
    const body = JSON.stringify(payload(`tamper-${Date.now()}`));
    const headers = sign(body);
    expect((await send(request, body.replace("E2E Lender", "Attacker"), headers)).status()).toBe(401);
  });

  test("does not leak why a request was rejected", async ({ request }) => {
    const body = JSON.stringify(payload("leak"));
    const res = await send(request, body, {});
    expect(await res.json()).toEqual({ error: "invalid signature" });
  });
});
