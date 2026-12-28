"use client";

import { useEffect, useRef } from "react";
import { MOST_RECORDING_SECONDS } from "@/lib/ai/audio";
import { MicIcon } from "../icons";

/** Starts a recording. Only faded, as Send is, so that the focus stays on it. */
export function MicButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className="chip chip-icon shrink-0 aria-disabled:opacity-40"
      aria-label="Ask by voice"
      title="Ask by voice"
      aria-disabled={disabled}
      onClick={onClick}
    >
      <MicIcon />
    </button>
  );
}

/** Stands for the question field while a question is spoken. */
export function RecordingBar({
  seconds,
  full,
  disabled,
  onSend,
  onCancel,
}: {
  seconds: number;
  /** Whether the longest time has stopped it. */
  full: boolean;
  /** Whether it cannot be sent now. */
  disabled: boolean;
  onSend: () => void;
  onCancel: () => void;
}) {
  const send = useRef<HTMLButtonElement>(null);
  // The button that started the recording is gone, and Esc works only from inside the panel.
  useEffect(() => send.current!.focus(), []);
  return (
    <div data-recording role="group" aria-label="Recording" className="flex min-h-[calc(2lh+0.75rem+2px)] flex-wrap items-center gap-2">
      <p className="mr-auto flex gap-2 font-semibold">
        <span aria-live="polite">{full ? `Stopped at ${MOST_RECORDING_SECONDS} s` : "Recording"}</span>
        {/* A screen reader is not told of each second. */}
        {!full && (
          <span aria-hidden className="font-normal tabular-nums">
            {seconds} s of {MOST_RECORDING_SECONDS} s
          </span>
        )}
      </p>
      {/* Together, where the narrowest screens put them on a line of their own. */}
      <div className="ml-auto flex gap-2">
        <button type="button" className="chip" onClick={onCancel}>
          Cancel
        </button>
        <button
          ref={send}
          type="button"
          className="btn btn-primary aria-disabled:opacity-40"
          aria-disabled={disabled}
          onClick={() => !disabled && onSend()}
        >
          {full ? "Send" : "Stop and send"}
        </button>
      </div>
    </div>
  );
}
