"use client";

import { useSyncExternalStore, type Ref } from "react";
import { createPortal } from "react-dom";
import { Busy } from "./busy";
import type { Chat } from "./use-chat";

/** The head of a robot, which marks the ways into the chat. */
export const Robot = ({ size = 28 }: { size?: number }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width={size}
    height={size}
    className="shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
  >
    <path d="M12 7.5v-4M1.75 11.5v5M22.25 11.5v5M9 17h6" />
    <path d="M4.5 7.5h15v13h-15z" />
    <path d="M10.5 1.5h3v3h-3zM8 11h2v2H8zM14 11h2v2h-2z" fill="currentColor" stroke="none" />
  </svg>
);

const never = () => () => {};
/** The place that the frame of the list page has for the button, ahead of what the page holds. */
const slot = () => document.getElementById("floating");

/**
 * The way into the chat, a circle at the bottom right while the panel is away. What the chat is doing
 * does not fit inside it, so that is said in a tag beside it, part of the same button.
 */
export function AskButton({ chat, ref }: { chat: Chat; ref: Ref<HTMLButtonElement> }) {
  const place = useSyncExternalStore(never, slot, () => null);
  const { status } = chat;
  const name = status ? `Ask AI · ${status}` : "Ask AI";

  return (
    <>
      {!chat.isOpen &&
        place &&
        createPortal(
          // Above the headers of the table, under an open menu of one.
          <button
            ref={ref}
            type="button"
            data-ask
            aria-label={name}
            title={name}
            className="fixed right-4 bottom-[calc(1rem+var(--ask-lift))] z-15 flex cursor-pointer items-center gap-2 rounded-full"
            onClick={chat.open}
          >
            {status && (
              <span
                data-state
                className="flex items-center gap-2 border border-ink bg-surface px-3 py-1.5 text-sm font-semibold whitespace-nowrap shadow-[0_4px_16px_rgb(0_0_0/0.35)]"
              >
                {status === "Thinking…" && <Busy />}
                {status}
              </span>
            )}
            <span
              data-circle
              className="btn btn-primary size-14 shrink-0 justify-center rounded-full p-0 shadow-[0_4px_16px_rgb(0_0_0/0.35)]"
            >
              <Robot />
            </span>
          </button>,
          place,
        )}
      {/* Said to a screen reader while the panel is away. It is no `status`: the count is the one. */}
      <span aria-live="polite" className="sr-only">
        {!chat.isOpen && status}
      </span>
    </>
  );
}
