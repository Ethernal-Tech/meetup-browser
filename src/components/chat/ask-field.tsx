"use client";

import { useState, type FormEvent, type Ref } from "react";
import { MOST_QUESTION } from "@/lib/ai/chat";
import { Busy } from "./busy";
import type { Chat } from "./use-chat";

/** The field beside the heading of the list. While the panel is closed, it leads back to it. */
export function AskField({ chat, disabled, ref }: { chat: Chat; disabled: boolean; ref: Ref<HTMLInputElement> }) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chat.send(text)) setText("");
  };
  const closed = chat.panel === "closed" && (chat.turns.length > 0 || chat.pending !== null);

  return (
    <div className="flex min-w-0 flex-1 basis-80 flex-wrap items-center gap-2">
      <form className="flex min-w-0 flex-1 basis-64 gap-2" onSubmit={submit}>
        <input
          ref={ref}
          type="text"
          className="field min-w-0 flex-1"
          aria-label="Describe what you want to find"
          placeholder="Describe what you want to find…"
          maxLength={MOST_QUESTION}
          disabled={disabled}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {/* While an answer is awaited only faded, so that the focus stays on it. */}
        <button
          type="submit"
          className="btn shrink-0 disabled:opacity-40 aria-disabled:opacity-40"
          disabled={disabled}
          aria-disabled={chat.busy}
        >
          Ask AI
        </button>
      </form>
      {closed && (
        <button type="button" className={`chip ${chat.status ? "chip-on" : ""}`} onClick={chat.open}>
          {chat.status === "Thinking…" && <Busy />}
          Show chat{chat.status && ` · ${chat.status}`}
        </button>
      )}
      {/* Said to a screen reader while the panel is away. It is no `status`: the count is the one. */}
      <span aria-live="polite" className="sr-only">
        {chat.panel !== "open" && chat.status}
      </span>
    </div>
  );
}
