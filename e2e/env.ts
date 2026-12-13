import { readFileSync } from "node:fs";

export function readEnvFile(path: string): Record<string, string> {
  try {
    return Object.fromEntries(
      readFileSync(path, "utf8").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
    );
  } catch {
    return {};
  }
}

export const n8nEnv = readEnvFile(".env.n8n");
export const N8N_URL = "http://localhost:5678";
export const MAILPIT_URL = "http://localhost:8025";
export const convexSiteUrl = (process.env.NEXT_PUBLIC_CONVEX_URL ?? "").replace(".convex.cloud", ".convex.site");
export const e2eUsers = { admin: process.env.E2E_ADMIN_EMAIL, user: process.env.E2E_USER_EMAIL };
export const flowsEnabled = Boolean(e2eUsers.admin && e2eUsers.user);
