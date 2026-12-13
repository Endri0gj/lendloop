"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function HeaderAuth() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <div className="h-9 w-28" aria-hidden />;
  if (isSignedIn) {
    return (
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="btn btn-sm">Open dashboard</Link>
        <UserButton />
      </div>
    );
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/dashboard">
      <button className="btn btn-sm">Sign in</button>
    </SignInButton>
  );
}

export function HeroCta() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <div className="h-12" aria-hidden />;
  if (isSignedIn) {
    return <Link href="/dashboard" className="btn btn-primary h-12 px-6 text-base">Open dashboard<ArrowRight className="size-4" aria-hidden /></Link>;
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/dashboard">
      <button className="btn btn-primary h-12 px-6 text-base">Sign in to lend or borrow<ArrowRight className="size-4" aria-hidden /></button>
    </SignInButton>
  );
}
