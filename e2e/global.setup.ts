import { clerkSetup } from "@clerk/testing/playwright";
import { flowsEnabled } from "./env";

export default async function globalSetup() {
  if (flowsEnabled) await clerkSetup();
}
