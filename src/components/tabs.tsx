"use client";

import Link from "next/link";

const tabs = [
  ["events", "/", "Events"],
  ["library", "/library/", "Library"],
] as const;
export type Tab = (typeof tabs)[number][0];

/**
 * The two parts of the site. Each is a `Link`: a page that loads anew loses a key that is only in
 * memory.
 */
export function Tabs({ current, className }: { current: Tab; className: string }) {
  return (
    <nav aria-label="Sections" className={`flex gap-4 ${className}`}>
      {tabs.map(([id, href, name]) => (
        <Link
          key={id}
          href={href}
          aria-current={id === current ? "page" : undefined}
          // To the page that is open, it would empty the address and leave the list as it is filtered.
          onNavigate={id === current ? (event) => event.preventDefault() : undefined}
          className="flex min-h-10 items-center border-b-2 border-transparent px-1 font-medium hover:border-edge aria-[current=page]:border-link aria-[current=page]:font-semibold"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
