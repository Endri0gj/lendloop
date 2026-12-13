"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Wordmark } from "@/components/wordmark";
import { api } from "@/convex/_generated/api";

const links = [
  { href: "/dashboard", label: "Browse" },
  { href: "/dashboard/listings", label: "My listings" },
  { href: "/dashboard/requests", label: "My requests" },
  { href: "/dashboard/incoming", label: "Incoming" },
];

export function DashboardNav() {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const incoming = useQuery(api.loans.incoming, isAuthenticated ? {} : "skip");
  const store = useMutation(api.users.store);

  useEffect(() => {
    if (isAuthenticated) void store();
  }, [isAuthenticated, store]);

  const pending = incoming?.filter((l) => l.status === "pending").length ?? 0;
  const items = me?.isAdmin ? [...links, { href: "/dashboard/admin", label: "Admin" }] : links;

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 pb-1 pt-4 sm:px-6">
        <Wordmark />
        <UserButton />
      </div>
      <nav aria-label="Dashboard" className="mx-auto flex max-w-4xl gap-6 overflow-x-auto px-4 sm:px-6">
        {items.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 shrink-0 items-center gap-2 border-b-2 text-sm transition-colors ${active ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {label}
              {href === "/dashboard/incoming" && pending > 0 && (
                <span className="min-w-5 bg-ink px-1.5 text-center text-xs font-semibold text-bg" aria-label={`${pending} waiting for your response`}>{pending}</span>
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
