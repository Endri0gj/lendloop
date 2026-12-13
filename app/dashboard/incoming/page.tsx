"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { LoanList } from "@/components/loan-card";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming);
  return (
    <>
      <PageHeader title="Incoming requests" description="Neighbors asking to borrow your tools." />
      {loans === undefined ? <ListSkeleton />
        : loans.length === 0 ? (
          <EmptyState title="No requests yet" action={<Link href="/dashboard/listings" className="btn">View my listings</Link>}>
            When a neighbor asks to borrow one of your tools, it shows up here and you get an email.
          </EmptyState>
        ) : <LoanList loans={loans} as="lender" />}
    </>
  );
}
