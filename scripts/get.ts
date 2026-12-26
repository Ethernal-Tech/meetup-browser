const PAUSE_MS = 1_000;
const TIMEOUT_MS = 40_000;

/** `largest` sets a lower limit for one answer. */
export type Get = (url: string, limit?: { largest?: number }) => Promise<Buffer>;

/** Reads pages, of one site never more than one in a second. */
export function politeGet({ largest = 30_000_000 } = {}): Get {
  const turns = new Map<string, Promise<unknown>>();
  return (url, limit) => {
    const { hostname } = new URL(url);
    const before = turns.get(hostname);
    const answer = (before ?? Promise.resolve()).then(() => read(url, hostname, limit?.largest ?? largest));
    turns.set(
      hostname,
      answer.catch(() => {}).then(() => new Promise((resolve) => setTimeout(resolve, PAUSE_MS))),
    );
    return answer;
  };
}

async function read(url: string, hostname: string, largest: number): Promise<Buffer> {
  const response = await fetch(url, {
    // Another site has its own rules, and its own pause.
    redirect: "error",
    headers: { "user-agent": "event-list-reader/1.0" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} of ${hostname}`);
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of response.body ?? []) {
    size += part.length;
    if (size > largest) throw new Error(`the answer of ${hostname} is too large`);
    parts.push(part);
  }
  return Buffer.concat(parts);
}
