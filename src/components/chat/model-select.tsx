"use client";

import { useId } from "react";
import { chatModels, everydayModel, type ChatModel } from "@/lib/ai/models";

/** Which model of Google answers. */
export function ModelSelect({ model, onChange }: { model: ChatModel; onChange: (model: ChatModel) => void }) {
  const field = useId();
  const hint = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={field}>Model</label>
        <select
          id={field}
          className="field min-w-0 flex-1"
          aria-describedby={hint}
          value={model}
          onChange={(event) => onChange(chatModels.find(({ id }) => id === event.target.value)?.id ?? everydayModel)}
        >
          {chatModels.map(({ id, paid }) => (
            <option key={id} value={id}>
              {`${id}${id === everydayModel ? " (default)" : ""}${paid ? " (paid key)" : ""}`}
            </option>
          ))}
        </select>
      </div>
      <p id={hint} className="text-sm text-muted">
        Other models can be slower, and Google sets each its own limits and prices.
      </p>
    </div>
  );
}
