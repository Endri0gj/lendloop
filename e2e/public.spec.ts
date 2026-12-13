import { expect, test } from "@playwright/test";

test.describe("public page (signed out)", () => {
  test("shows the brand, tagline and a Clerk sign-in button", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/LendLoop/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Borrow what you need.");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Lend what you don't.");
    await expect(page.getByRole("button", { name: "Sign in to lend or borrow" })).toBeVisible();
  });

  test("lists available tools with name and category only", async ({ page }) => {
    await page.goto("/");
    const board = page.getByRole("region", { name: "Available right now" });
    const items = board.getByRole("listitem");
    await expect(items.first().or(board.getByText("Nothing is available right now"))).toBeVisible();

    for (const item of await items.all()) {
      const lines = (await item.innerText()).split("\n").map((l) => l.trim()).filter(Boolean);
      expect(lines, "a tool row is exactly: name, category").toHaveLength(2);
    }
    const text = await items.allInnerTexts();
    expect(text.join("\n")).not.toMatch(/Neighbor|Trusted|@|Request|Condition/i);
    await expect(board.getByRole("button", { name: /request|borrow|remove|edit|delete/i })).toHaveCount(0);
  });

  test("filters the public list by category", async ({ page }) => {
    await page.goto("/");
    const chips = page.getByRole("group", { name: "Filter by category" }).getByRole("button");
    await expect(chips.first()).toBeVisible();
    test.skip((await chips.count()) < 3, "needs at least two categories with tools");

    const second = chips.nth(1);
    const category = (await second.innerText()).toLowerCase();
    await second.click();
    await expect(second).toHaveAttribute("aria-pressed", "true");
    for (const item of await page.getByRole("region", { name: "Available right now" }).getByRole("listitem").all()) {
      expect((await item.innerText()).toLowerCase()).toContain(category);
    }
  });

  test("the sign-in button opens Clerk's sign-in dialog", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in to lend or borrow" }).click();
    await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
  });

  test("protects the dashboard: signed-out visitors are sent away to sign in", async ({ page }) => {
    await page.goto("/dashboard").catch(() => {});
    await expect.poll(() => page.url()).not.toMatch(/localhost:3000\/dashboard/);
  });

  test("loads without console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });

  test("is usable: landmarks, named controls and no horizontal scroll", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    for (const button of await page.getByRole("button").all()) {
      expect((await button.innerText()).trim() || (await button.getAttribute("aria-label")), "every button has a name").toBeTruthy();
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("explains how it works", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Step 3" })).toBeVisible();
  });
});
