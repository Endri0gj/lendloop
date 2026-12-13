"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { LoanList } from "@/components/loan-card";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/page-ui";
import { api } from "@/convex/_generated/api";

export default function MyRequestsPage() {
  const loans = useQuery(api.loans.myRequests);
  return (
    <>
      <PageHeader title="My requests" description="Tools you've asked to borrow." />
      {loans === undefined ? <ListSkeleton />
        : loans.length === 0 ? (
          <EmptyState title="You haven't requested anything" action={<Link href="/dashboard" className="btn btn-primary">Browse tools</Link>}>
            Pick a tool, choose your dates, and the owner gets an email to approve or decline.
          </EmptyState>
        ) : <LoanList loans={loans} as="borrower" />}
    </>
  );
}
