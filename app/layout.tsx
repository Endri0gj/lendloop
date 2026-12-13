import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

// pages are client-rendered behind Clerk, so skip the instant-navigation check
export const instant = false;

const clerkAppearance = {
  variables: { colorPrimary: "#141414", colorBackground: "#ffffff", colorText: "#141414", borderRadius: "0", fontFamily: "inherit" },
  elements: { avatarBox: { borderRadius: 0 }, card: { boxShadow: "none", border: "1px solid #e3e3df" } },
};

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Suspense>
          <ClerkProvider appearance={clerkAppearance}>
            <Providers>{children}</Providers>
          </ClerkProvider>
        </Suspense>
      </body>
    </html>
  );
}
