/** Of the free models, the one with the most requests a day. */
export const everydayModel = "gemini-3.5-flash-lite";

/**
 * The models that the visitor can choose for the chat, the default first, with the ids of Google's
 * docs as read on 27 December 2026. A `paid` one takes only a key of a project with billing.
 */
export const chatModels = [
  { id: everydayModel, paid: false },
  { id: "gemini-3.8-flash", paid: false },
  { id: "gemini-helium", paid: false },
  { id: "gemini-4-carbon", paid: true },
  { id: "gemini-4-neon", paid: true },
] as const;
export type ChatModel = (typeof chatModels)[number]["id"];
