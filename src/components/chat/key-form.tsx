"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { isShared, saveKey } from "@/lib/ai/key";
import { basePath, siteUrl } from "@/lib/site";

const problems = {
  box: "Tick the box to go on.",
  key: "That is not a key: it has 20 to 200 characters, without spaces.",
};

/** Asks the visitor for their own key of Google. What else is chosen before asking stands above its button. */
export function KeyForm({
  children,
  onSaved,
  ref,
}: {
  children: ReactNode;
  onSaved: () => void;
  ref: RefObject<HTMLInputElement | null>;
}) {
  const [adult, setAdult] = useState(false);
  const [remember, setRemember] = useState(false);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);
  const shared = isShared(basePath, siteUrl);
  const hint = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!adult) return setProblem("box");
    // Read once and cleared: a field that React holds would write the key into the markup of the page.
    const field = ref.current!;
    const saved = saveKey(field.value, remember);
    field.value = "";
    if (!saved) return setProblem("key");
    onSaved();
  };

  return (
    <form className="flex flex-col gap-1.5 border border-edge px-3 py-2" onSubmit={submit}>
      <p>
        To ask, you need your own Gemini API key. You get one in{" "}
        <a
          className="text-link underline"
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google AI Studio<span className="sr-only"> (opens in a new tab)</span>
        </a>
        .
      </p>
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          Your Gemini API key
          <input
            ref={ref}
            type="password"
            className="field w-full"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hint}
          />
        </label>
        <p id={hint} className="text-sm text-muted">
          If your browser offers to save the key as a password, decline.
        </p>
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-link"
          checked={adult}
          onChange={(event) => setAdult(event.target.checked)}
        />
        <span>
          I am 18 or older. If I am in the EU, the EEA, Switzerland or the United Kingdom, my key belongs to a Google
          project with billing turned on, because Google&apos;s terms ask for that there. Google may then charge me for
          what I use.
        </span>
      </label>
      {!shared && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-link"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          Remember on this device
        </label>
      )}
      <details className="text-sm text-muted">
        <summary className="min-h-8 cursor-pointer content-center">More</summary>
        <p>
          The key goes only to Google. With a free key, Google may use what you ask and what it answers to improve its
          products, and people may read it, except in the EEA, Switzerland and the United Kingdom, where other rules
          apply.{" "}
          <Link className="text-link underline" href="/privacy/" target="_blank" rel="noopener">
            Read about privacy<span className="sr-only"> (opens in a new tab)</span>
          </Link>
          .
        </p>
        {shared && <p className="mt-1">The key is kept only while this page is open: after a reload you enter it again.</p>}
      </details>
      {children}
      <p className="text-sm">
        With a free key, people at Google may read or hear what you ask, except in the EEA, Switzerland and the United
        Kingdom, where other rules apply.
      </p>
      {problem && <p role="alert">{problems[problem]}</p>}
      <button type="submit" className="btn btn-primary self-start">
        Save the key
      </button>
    </form>
  );
}
