# Task 01 deviations

- Decided (class 4): the fakes of `sort.test.ts` take a `Question` and the helper of `gemini.test.ts` renames its field too. Evidence: `strictFunctionTypes` in `tsconfig.json`; `src/lib/ai/gemini.test.ts` passes `prompt`. Undo: restore the two lines of the task file.
- Decided (class 4): `everydayModel` is not consumed by `chat.ts`. Evidence: it lives in `models.ts` and `askGemini` sets the model. Undo: restore the Consumes line.
- Decided (class 4): the days of sent events are counted with `dayOf` of `list.ts`. Evidence: the list counts days in the visitor's zone and `lastDay` of `merge.ts` does not. Undo: restore the "Events sent" rule.
- Decided (class 3): the rules of the chat say that material is only what stands from a START line to its own END line; `untrusted` stays as it is for the sorting of topics. Evidence: the earlier exchanges stand between the end of the list and the start of the filters. Undo: drop the sentence.
- Decided (class 3): a quick period is said to the model as its days; language, price, provider, source and the past switch are not said. Evidence: the task file's rule on what is written from `query`; the answer's schema has no such filter. Undo: drop row S16.
- An answer whose `filters` has nothing in it takes all filters off (row S29, Plan revision). Why: "show me everything" changed nothing while the reply said it had. Approved by: the owner.
- For task 03: `reply.filters` can be a part with nothing in it; applied from `clearedQuery` as any other, it takes all filters off. Why: review of task 01. Approved by: main session.
