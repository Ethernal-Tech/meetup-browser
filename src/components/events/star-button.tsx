"use client";

import { StarIcon } from "../icons";

/** Keeps an event in "My list", or takes it out. */
export function StarButton({ title, saved, onClick }: { title: string; saved: boolean; onClick: () => void }) {
  const name = saved ? `Remove ${title} from my list` : `Save ${title}`;
  return (
    <button
      type="button"
      className={`chip chip-icon float-right ml-2 ${saved ? "text-link" : ""}`}
      aria-pressed={saved}
      aria-label={name}
      title={name}
      onClick={onClick}
    >
      <StarIcon filled={saved} />
    </button>
  );
}
