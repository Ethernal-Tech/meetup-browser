import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Shell>
      <h1 className="giant mt-8">Page not found</h1>
      <p className="mt-6 mb-6 max-w-[55ch] text-xl">There is no page at this address.</p>
      <Link href="/" className="btn">
        All events
      </Link>
    </Shell>
  );
}
