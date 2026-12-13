"use client";

import { ConvexError } from "convex/values";
import { useState } from "react";
import { useToast } from "@/components/toast";

export function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function run<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      if (success) toast(success);
      return result;
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}
