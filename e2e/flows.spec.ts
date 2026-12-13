import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { e2eUsers, flowsEnabled, MAILPIT_URL } from "./env";

// needs E2E_ADMIN_EMAIL and E2E_USER_EMAIL, see .env.example
test.skip(!flowsEnabled, "Set E2E_ADMIN_EMAIL and E2E_USER_EMAIL to run the signed-in flows");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const drill = `E2E drill ${run}`;
const rake = `E2E rake ${run}`;
let admin: Page;
let user: Page;

async function signedInPage(browser: Browser, emailAddress: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Browse tools" })).toBeVisible();
  return page;
}

const card = (page: Page, name: string): Locator => page.getByRole("listitem").filter({ hasText: name });
const toast = (page: Page, text: string | RegExp) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
const loaded = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
};
const nav = (page: Page) => page.getByRole("navigation", { name: "Dashboard" });

async function listTool(page: Page, name: string, category: string, description: string) {
  await page.goto("/dashboard/listings");
  await page.getByRole("button", { name: "List a tool" }).first().click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Category").selectOption(category);
  await page.getByLabel("Short description").fill(description);
  await page.getByRole("button", { name: "List tool" }).click();
  await toast(page, "Tool listed");
  await expect(card(page, name)).toBeVisible();
}

async function request(page: Page, tool: string) {
  await page.goto("/dashboard");
  await card(page, tool).getByRole("button", { name: "Request to borrow" }).click();
  await card(page, tool).getByRole("button", { name: "Send request" }).click();
  await toast(page, "Request sent");
}

async function mailSubjects(request: Page["request"]) {
  const res = await request.get(`${MAILPIT_URL}/api/v1/messages`).catch(() => null);
  return res?.ok() ? ((await res.json()).messages as { Subject: string }[]).map((m) => m.Subject) : null;
}

test.beforeAll(async ({ browser }) => {
  admin = await signedInPage(browser, e2eUsers.admin!);
  user = await signedInPage(browser, e2eUsers.user!);
});

test.afterAll(async () => {
  await admin.goto("/dashboard/incoming").catch(() => {});
  await loaded(admin);
  for (const open of await admin.getByRole("listitem").filter({ hasText: "E2E " }).getByRole("button", { name: "Mark as returned" }).all()) {
    await open.click().catch(() => {});
  }
  for (const page of [admin, user]) {
    await page.goto("/dashboard/listings").catch(() => {});
    await loaded(page);
    const rows = page.getByRole("listitem").filter({ hasText: "E2E " });
    while (await rows.count()) {
      const before = await rows.count();
      await rows.first().getByRole("button", { name: "Delete" }).click();
      await rows.first().getByRole("button", { name: "Confirm delete" }).click();
      await expect(rows).toHaveCount(before - 1, { timeout: 5000 }).catch(() => {});
      if ((await rows.count()) >= before) break;
    }
  }
});

test.describe("roles", () => {
  test("only the admin sees the Admin tab and page", async () => {
    await expect(nav(admin).getByRole("link", { name: "Admin" })).toBeVisible();
    await expect(nav(user).getByRole("link", { name: "Admin" })).toHaveCount(0);

    await user.goto("/dashboard/admin");
    await expect(user.getByText("Admins only")).toBeVisible();
    await expect(user.getByText("Automation health")).toHaveCount(0);

    await admin.goto("/dashboard/admin");
    await expect(admin.getByText("Automation health")).toBeVisible();
    await expect(admin.getByRole("heading", { name: "All loans" })).toBeVisible();
  });
});

test.describe("framework health", () => {
  test("every dashboard page renders without console or page errors", async () => {
    const errors: string[] = [];
    admin.on("console", (m) => m.type() === "error" && errors.push(m.text().split("\n")[0]));
    admin.on("pageerror", (e) => errors.push(e.message.split("\n")[0]));
    for (const path of ["/dashboard", "/dashboard/listings", "/dashboard/requests", "/dashboard/incoming", "/dashboard/admin"]) {
      await admin.goto(path);
      await loaded(admin);
    }
    expect(errors).toEqual([]);
    admin.removeAllListeners("console");
    admin.removeAllListeners("pageerror");
  });
});

test.describe("listing tools", () => {
  test("rejects an empty form (required fields) and lists a valid tool", async () => {
    await user.goto("/dashboard/listings");
    await user.getByRole("button", { name: "List a tool" }).first().click();
    await user.getByRole("button", { name: "List tool" }).click();
    await expect(user.getByRole("heading", { name: "List a tool" })).toBeVisible();
    await user.getByRole("button", { name: "Cancel" }).click();

    await listTool(admin, drill, "power tools", "18V drill with two batteries.");
    await listTool(user, rake, "garden", "Lightweight leaf rake.");
  });

  test("lets an owner edit their own listing", async () => {
    await user.goto("/dashboard/listings");
    await card(user, rake).getByRole("button", { name: "Edit" }).click();
    await user.getByLabel("Short description").fill("Lightweight leaf rake, 24 tines.");
    await user.getByRole("button", { name: "Save changes" }).click();
    await toast(user, "Listing updated");
    await expect(card(user, rake)).toContainText("24 tines");
  });

  test("shows all tools with availability, and filters by category and search", async () => {
    await user.goto("/dashboard");
    await expect(card(user, drill)).toContainText("Available");
    const chips = user.getByRole("group", { name: "Filter by category" });
    await chips.getByRole("button", { name: "garden" }).click();
    await expect(card(user, rake)).toBeVisible();
    await expect(card(user, drill)).toHaveCount(0);
    await chips.getByRole("button", { name: "All" }).click();
    await user.getByLabel("Search tools").fill(`drill ${run}`);
    await expect(card(user, drill)).toBeVisible();
    await expect(card(user, rake)).toHaveCount(0);
    await user.getByLabel("Search tools").fill("");
  });

  test("shows listed tools on the public page without owner details", async ({ browser }) => {
    const anon = await (await browser.newContext()).newPage();
    await anon.goto("/");
    const board = anon.getByRole("region", { name: "Available right now" });
    await expect(board.getByRole("listitem").filter({ hasText: drill })).toBeVisible();
    expect(await board.getByRole("listitem").filter({ hasText: drill }).innerText()).not.toMatch(/Neighbor|@|18V/);
    await anon.close();
  });
});

test.describe("permissions on other people's tools", () => {
  test("a user cannot remove or edit someone else's listing, nor borrow their own", async () => {
    await user.goto("/dashboard");
    await expect(card(user, drill).getByRole("button", { name: "Remove" })).toHaveCount(0);
    await expect(card(user, rake).getByRole("button", { name: "Request to borrow" })).toHaveCount(0);
    await user.goto("/dashboard/listings");
    await expect(card(user, drill)).toHaveCount(0);
  });
});

test.describe("borrowing: request, approve, return", () => {
  test("a user requests a tool and then sees 'Waiting for approval' instead of a second Request", async () => {
    await request(user, drill);
    await expect(card(user, drill)).toContainText("Waiting for approval");
    await expect(card(user, drill).getByRole("button", { name: "Request to borrow" })).toHaveCount(0);
    await user.reload();
    await expect(card(user, drill)).toContainText("Waiting for approval");

    await user.goto("/dashboard/requests");
    await expect(card(user, drill)).toContainText("Waiting for approval");
    await expect(card(user, drill).getByRole("button", { name: "Approve" })).toHaveCount(0);
  });

  test("the lender sees it under Incoming with a pending count, and the borrower cannot approve", async () => {
    await admin.goto("/dashboard/incoming");
    await expect(admin.getByText("Needs your response").first()).toBeVisible();
    await expect(card(admin, drill).getByRole("button", { name: "Approve" })).toBeVisible();
    await expect(nav(admin).getByRole("link", { name: /Incoming/ })).toContainText(/\d/);
    await user.goto("/dashboard/incoming");
    await expect(card(user, drill)).toHaveCount(0);
  });

  test("approving puts the tool on loan, hides it from the public list and notifies", async ({ browser }) => {
    await admin.goto("/dashboard/incoming");
    await card(admin, drill).getByRole("button", { name: "Approve" }).click();
    await toast(admin, "Approved");
    await expect(card(admin, drill)).toContainText("On loan");

    await user.goto("/dashboard/requests");
    await expect(card(user, drill)).toContainText("On loan");
    await user.goto("/dashboard");
    await expect(card(user, drill)).toContainText("On loan");
    await expect(card(user, drill).getByRole("button", { name: "Request to borrow" })).toHaveCount(0);

    const anon = await (await browser.newContext()).newPage();
    await anon.goto("/");
    await expect(anon.getByRole("region", { name: "Available right now" })).not.toContainText(drill);
    await anon.close();
  });

  test("an owner cannot delete a tool that is on loan", async () => {
    await admin.goto("/dashboard/listings");
    await card(admin, drill).getByRole("button", { name: "Delete" }).click();
    await card(admin, drill).getByRole("button", { name: "Confirm delete" }).click();
    await expect(admin.locator('p[role="alert"]')).toContainText("This tool is on loan or reserved");
    await expect(card(admin, drill)).toBeVisible();
  });

  test("the lender marks it returned and it is available again", async () => {
    await admin.goto("/dashboard/incoming");
    await card(admin, drill).getByRole("button", { name: "Mark as returned" }).click();
    await toast(admin, "Marked as returned");
    await expect(card(admin, drill)).toContainText("Returned");

    await user.goto("/dashboard/requests");
    await expect(card(user, drill)).toContainText("Returned");
    await user.goto("/dashboard");
    await expect(card(user, drill)).toContainText("Available");
  });

  test("a declined request is final for that request and the tool stays available", async () => {
    await request(admin, rake);
    await user.goto("/dashboard/incoming");
    await card(user, rake).getByRole("button", { name: "Decline" }).click();
    await toast(user, "Declined");
    await admin.goto("/dashboard/requests");
    await expect(card(admin, rake)).toContainText("Declined");
    await admin.goto("/dashboard");
    await expect(card(admin, rake)).toContainText("Available");
  });
});

test.describe("automation visibility", () => {
  test("each loan shows recent automation activity", async () => {
    await expect(async () => {
      await user.goto("/dashboard/requests");
      await expect(card(user, drill)).toContainText(/Status email sent/);
    }).toPass({ timeout: 30_000 });
  });

  test("n8n delivered the notification emails (needs n8n, Mailpit and the tunnel running)", async ({ request: api }) => {
    test.skip((await mailSubjects(api)) === null, "Mailpit is not running");
    await expect.poll(async () => (await mailSubjects(api)) ?? [], { timeout: 45_000 }).toEqual(
      expect.arrayContaining([`New request for your ${drill}`, `Approved: ${drill}`, `Returned: ${drill}`, `Declined: ${rake}`]),
    );
  });

  test("the admin page shows automation health and all loans", async () => {
    await admin.goto("/dashboard/admin");
    await expect(admin.getByText("Automation health")).toBeVisible();
    await expect(card(admin, drill)).toBeVisible();
    await expect(card(admin, rake)).toBeVisible();
  });
});

test.describe("admin powers", () => {
  test("an admin can mark a lender as Trusted, and the badge shows on their listings", async () => {
    await admin.goto("/dashboard");
    const ownerName = (await card(admin, rake).getByTestId("owner-name").innerText()).trim();

    await admin.goto("/dashboard/admin");
    const row = admin.getByRole("listitem").filter({ hasText: ownerName }).filter({ has: admin.getByRole("button", { name: /trusted/i }) });
    await expect(row).toBeVisible();
    if (await row.getByRole("button", { name: "Remove trusted status" }).count()) {
      await row.getByRole("button", { name: "Remove trusted status" }).click();
      await toast(admin, "Removed Trusted Lender badge");
    }
    await row.getByRole("button", { name: "Mark as Trusted Lender" }).click();
    await toast(admin, "Marked as Trusted Lender");

    await admin.goto("/dashboard");
    await expect(card(admin, rake)).toContainText("Trusted lender");

    await admin.goto("/dashboard/admin");
    await row.getByRole("button", { name: "Remove trusted status" }).click();
    await expect(row.getByRole("button", { name: "Mark as Trusted Lender" })).toBeVisible();
    await admin.goto("/dashboard");
    await expect(card(admin, rake)).not.toContainText("Trusted lender");
  });

  test("a regular user cannot mark anyone Trusted (the admin page is closed to them)", async () => {
    await user.goto("/dashboard/admin");
    await expect(user.getByRole("button", { name: /trusted/i })).toHaveCount(0);
  });

  test("an admin can remove any listing", async () => {
    await admin.goto("/dashboard");
    const target = card(admin, rake);
    await expect(target).toBeVisible();
    await target.getByRole("button", { name: "Remove" }).click();
    await target.getByRole("button", { name: "Confirm remove" }).click();
    await toast(admin, "Removed");
    await expect(card(admin, rake)).toHaveCount(0);
    await user.goto("/dashboard/listings");
    await expect(card(user, rake)).toHaveCount(0);
  });
});
