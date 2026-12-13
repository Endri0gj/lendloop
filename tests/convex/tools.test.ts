import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { admin, borrower, drill, lender, listTool, newBackend, rejectsWith, stranger } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("public list", () => {
  it("is readable without signing in and exposes only name and category", async () => {
    const t = newBackend();
    await listTool(t);
    const rows = await t.query(api.tools.listPublic, {});
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["category", "id", "name"]);
  });

  it("hides tools that are currently on loan", async () => {
    const t = newBackend();
    const toolId = await listTool(t);
    await t.run((ctx) => ctx.db.insert("loans", {
      toolId, toolName: drill.name, lenderId: lender.subject, borrowerId: borrower.subject,
      startDate: "2000-01-01", endDate: "2000-01-02", status: "approved",
    }));
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
  });
});

describe("signed-in list", () => {
  it("requires sign-in", async () => {
    const t = newBackend();
    await rejectsWith(t.query(api.tools.list, {}), "Sign in required");
  });

  it("shows owner and availability, and filters by category", async () => {
    const t = newBackend();
    await listTool(t, lender);
    await listTool(t, lender, { name: "Rake", category: "garden" });
    const all = await t.withIdentity(borrower).query(api.tools.list, {});
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ ownerName: "Lee Lender", available: true, isMine: false });
    const garden = await t.withIdentity(borrower).query(api.tools.list, { category: "garden" });
    expect(garden.map((x) => x.name)).toEqual(["Rake"]);
  });
});

describe("create / validate", () => {
  it("requires sign-in", async () => {
    const t = newBackend();
    await rejectsWith(t.mutation(api.tools.create, drill), "Sign in required");
  });

  it.each([
    ["empty name", { name: "   " }, "Name is required"],
    ["long name", { name: "x".repeat(81) }, "too long"],
    ["unknown category", { category: "weapons" }, "Invalid category"],
    ["unknown condition", { condition: "broken" }, "Invalid condition"],
    ["empty description", { description: "" }, "Description is required"],
  ])("rejects %s", async (_label, patch, message) => {
    const t = newBackend();
    await rejectsWith(listTool(t, lender, patch), message);
  });

  it("trims input", async () => {
    const t = newBackend();
    await listTool(t, lender, { name: "  Saw  " });
    const [tool] = await t.withIdentity(lender).query(api.tools.mine, {});
    expect(tool.name).toBe("Saw");
  });
});

describe("ownership and roles", () => {
  it("lets only the owner edit; others see 'not found', admins cannot edit either", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    const edit = { toolId, ...drill, name: "Renamed" };
    await t.withIdentity(lender).mutation(api.tools.update, edit);
    await rejectsWith(t.withIdentity(stranger).mutation(api.tools.update, edit), "Listing not found");
    await rejectsWith(t.withIdentity(admin).mutation(api.tools.update, edit), "Listing not found");
  });

  it("lets the owner delete their own tool", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    await t.withIdentity(lender).mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
  });

  it("blocks a regular user from deleting someone else's tool", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    await rejectsWith(t.withIdentity(stranger).mutation(api.tools.remove, { toolId }), "Listing not found");
  });

  it("lets an admin remove any listing", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    await t.withIdentity(admin).mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
  });

  it("does not let a user claim admin through their own metadata", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    const fake = { ...stranger, role: "user" };
    await rejectsWith(t.withIdentity(fake).mutation(api.tools.remove, { toolId }), "Listing not found");
  });

  it("refuses removal while the tool is on loan", async () => {
    const t = newBackend();
    const toolId = await listTool(t, lender);
    await t.run((ctx) => ctx.db.insert("loans", {
      toolId, toolName: drill.name, lenderId: lender.subject, borrowerId: borrower.subject,
      startDate: "2000-01-01", endDate: "2000-01-02", status: "approved",
    }));
    await rejectsWith(t.withIdentity(lender).mutation(api.tools.remove, { toolId }), "on loan");
  });
});
