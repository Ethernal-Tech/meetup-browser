"use client";

import { Shell } from "@/components/shell";

export default function ErrorPage() {
  return (
    <Shell>
      <h1 className="giant mt-8">Something went wrong</h1>
      <p className="mt-6 mb-6 max-w-[55ch] text-xl">Your saved settings are not affected.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
        Reload the page
      </button>
    </Shell>
  );
}
