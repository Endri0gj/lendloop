"use client";

import { AuthLoading, Authenticated } from "convex/react";
import { DashboardNav } from "@/components/dashboard-nav";
import { ListSkeleton } from "@/components/page-ui";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      <DashboardNav />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <AuthLoading><ListSkeleton /></AuthLoading>
        <Authenticated>{children}</Authenticated>
      </main>
    </>
  );
}
