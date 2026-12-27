"use client";

import { useId } from "react";
import { chatModels, everydayModel, type ChatModel } from "@/lib/ai/models";

/** Which model of Google answers. */
export function ModelSelect({ model, onChange }: { model: ChatModel; onChange: (model: ChatModel) => void }) {
  const field = useId();
  const hint = useId();
  // Said only of another model, so that the foot of the panel stays low.
  const other = model !== everydayModel;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={field}>Model</label>
        <select
          id={field}
          className="field min-w-0 flex-1"
          aria-describedby={other ? hint : undefined}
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
      {other && (
        <p id={hint} className="text-sm text-muted">
          Other models can be slower, and Google sets each its own limits and prices. With a paid key each question,
          which carries the whole list of events, is charged.
        </p>
      )}
    </div>
  );
}
