import { convexTest } from "convex-test";
import { expect, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.*s");

export function newBackend() {
  vi.useFakeTimers();
  return convexTest(schema, modules);
}

export type Backend = ReturnType<typeof newBackend>;

export const admin = { subject: "user_admin", name: "Ada Admin", email: "ada@example.com", role: "admin" };
export const lender = { subject: "user_lender", name: "Lee Lender", email: "lee@example.com" };
export const borrower = { subject: "user_borrower", name: "Bo Borrower", email: "bo@example.com" };
export const stranger = { subject: "user_stranger", name: "Sam Stranger", email: "sam@example.com" };

export const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

export const drill = { name: "Cordless drill", category: "power tools", condition: "good", description: "18V, two batteries." };

export async function listTool(t: Backend, owner = lender, overrides: Partial<typeof drill> = {}) {
  return t.withIdentity(owner).mutation(api.tools.create, { ...drill, ...overrides });
}

export async function rejectsWith(promise: Promise<unknown>, text: string) {
  try {
    await promise;
  } catch (e) {
    const data = (e as { data?: unknown }).data ?? (e as Error).message;
    expect(String(data)).toContain(text);
    return;
  }
  throw new Error(`Expected rejection containing "${text}", but it resolved`);
}
