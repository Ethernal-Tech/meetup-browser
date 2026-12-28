// A recorded question: which type is recorded, which is sent, and how much of it.

export const MOST_RECORDING_SECONDS = 60;
export const MOST_RECORDING_BYTES = 5 * 1024 * 1024;

/** What a browser is asked to record, the first that it can. */
export const recordedTypes = ["audio/webm", "audio/ogg", "audio/mp4"] as const;

/** A recording in the form of a request. */
export interface Recording {
  data: string;
  mime: string;
}

const sent: Record<string, string> = {
  "audio/webm": "audio/webm",
  "video/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/mp4": "audio/m4a",
};

/** The type that is sent for a recorded one, or `null` when Google is not sent such a recording. */
export function sentType(recorded: string): string | null {
  return sent[recorded.split(";")[0]!.trim().toLowerCase()] ?? null;
}

/** The recording as it is sent, or why it is not. */
export async function recordingOf(blob: Blob, type: string): Promise<Recording | "empty" | "large" | "type"> {
  if (blob.size === 0) return "empty";
  if (blob.size > MOST_RECORDING_BYTES) return "large";
  const mime = sentType(type);
  if (!mime) return "type";
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // In pieces: one call takes only so many arguments.
  let binary = "";
  for (let at = 0; at < bytes.length; at += 32_768) binary += String.fromCharCode(...bytes.subarray(at, at + 32_768));
  return { data: btoa(binary), mime };
}
