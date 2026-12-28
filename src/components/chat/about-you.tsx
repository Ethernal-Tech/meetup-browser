"use client";

import { useState } from "react";
import { MOST_PROFILE } from "@/lib/ai/chat";
import { isShared } from "@/lib/ai/key";
import { forgetProfile, saveProfile, useProfile, useUnkept } from "@/lib/profile";
import { basePath, siteUrl } from "@/lib/site";

/** What the visitor says of themselves, which goes with each question once it is saved. */
export function AboutYou({
  id,
  draft,
  onDraft,
  answered,
  alone,
}: {
  id: string;
  /** What is typed and not saved, or `null` while the field shows what is saved. */
  draft: string | null;
  onDraft: (draft: string | null) => void;
  /** Whether a conversation has answers, which go with the next question there. */
  answered: boolean;
  /** Whether there is one conversation, which cannot be closed. */
  alone: boolean;
}) {
  const saved = useProfile();
  const unkept = useUnkept();
  const text = draft ?? saved;
  const unsaved = draft !== null && draft !== saved;
  /** Whether a press forgot the text, and nothing was typed since. */
  const [forgot, setForgot] = useState(false);
  const gone = forgot && !saved && unkept === null;

  const act = (how: () => void, forgets: boolean) => () => {
    how();
    onDraft(null);
    setForgot(forgets);
  };

  const held = "Your browser will not keep it, so it is held only until you leave the page. It is sent to Google with each question.";
  const says = () => {
    if (unsaved) return "Not saved yet. Only the saved text is sent.";
    if (unkept === "stuck") return "Your browser may still keep it.";
    if (unkept === "held") return held;
    if (unkept === "held-old") return `${held} Your browser may still keep the old one.`;
    // Said also when nothing was edited, so that a press changes the line.
    if (gone) {
      const until = alone ? "you reload the page" : "you close those conversations or reload the page";
      const repeated = answered ? ` Earlier answers may still repeat it until ${until}.` : "";
      return `Forgotten. It is no longer sent with your questions.${repeated}`;
    }
    return "Kept in this browser and sent to Google with each question.";
  };

  return (
    <div id={id} data-about className="flex flex-col gap-2 border-b border-line px-4 py-2">
      <label className="flex flex-col gap-1">
        What you do and where you want to grow
        <textarea
          rows={3}
          className="field w-full resize-none py-1.5"
          maxLength={MOST_PROFILE}
          value={text}
          onChange={(event) => {
            onDraft(event.target.value);
            setForgot(false);
          }}
        />
      </label>
      <div className="flex gap-2">
        <button type="button" className="chip" onClick={act(() => saveProfile(text), !text.trim())}>
          Save
        </button>
        <button type="button" className="chip" onClick={act(forgetProfile, true)}>
          Forget
        </button>
      </div>
      {/* Always here, so that a screen reader says what changes. It is no `status`: the count is the one. */}
      <p aria-live="polite" className="text-sm text-muted">
        {says()}
        {/* Nothing of a text that is only held, or forgotten, can be read by them. */}
        {unkept !== "held" && !gone && isShared(basePath, siteUrl) && " Other sites of the same owner can read and change it."}
      </p>
    </div>
  );
}
