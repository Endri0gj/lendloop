import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { admin, borrower, lender, listTool, newBackend, rejectsWith } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("admin-only functions", () => {
  it("rejects signed-out callers, regular users, and accepts admins", async () => {
    const t = newBackend();
    await listTool(t);
    const adminOnly = [api.loans.adminAll, api.users.lenders, api.automation.recentFailures] as const;
    for (const fn of adminOnly) {
      await rejectsWith(t.query(fn, {}), "Sign in required");
      await rejectsWith(t.withIdentity(lender).query(fn, {}), "Admin only");
      await rejectsWith(t.withIdentity(borrower).query(fn, {}), "Admin only");
      await expect(t.withIdentity(admin).query(fn, {})).resolves.toBeDefined();
    }
  });

  it("lets only an admin mark a lender as Trusted", async () => {
    const t = newBackend();
    await listTool(t, lender);
    await rejectsWith(t.withIdentity(lender).mutation(api.users.setTrusted, { subject: lender.subject, trusted: true }), "Admin only");
    await rejectsWith(t.withIdentity(borrower).mutation(api.users.setTrusted, { subject: lender.subject, trusted: true }), "Admin only");
    await t.withIdentity(admin).mutation(api.users.setTrusted, { subject: lender.subject, trusted: true });
    const [tool] = await t.withIdentity(borrower).query(api.tools.list, {});
    expect(tool.ownerTrusted).toBe(true);
    await t.withIdentity(admin).mutation(api.users.setTrusted, { subject: lender.subject, trusted: false });
    const [after] = await t.withIdentity(borrower).query(api.tools.list, {});
    expect(after.ownerTrusted).toBe(false);
  });

  it("reports whether the viewer is an admin, from the verified claim", async () => {
    const t = newBackend();
    expect((await t.withIdentity(admin).query(api.users.me, {})).isAdmin).toBe(true);
    expect((await t.withIdentity(lender).query(api.users.me, {})).isAdmin).toBe(false);
    expect((await t.withIdentity({ ...lender, role: "superuser" }).query(api.users.me, {})).isAdmin).toBe(false);
  });

  it("falls back to a distinguishable name when the profile has none", async () => {
    const t = newBackend();
    const me = await t.withIdentity({ subject: "user_abcd1234", email: "x@example.com" }).query(api.users.me, {});
    expect(me.name).toBe("Neighbor 1234");
  });

  it("lets admins see every loan", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await t.withIdentity(borrower).mutation(api.loans.request, { toolId, startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10) });
    expect(await t.withIdentity(admin).query(api.loans.adminAll, {})).toHaveLength(1);
  });
});
