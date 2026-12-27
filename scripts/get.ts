const TIMEOUT_MS = 40_000;

/** `largest` sets a lower limit for one answer. */
export type Get = (url: string, limit?: { largest?: number }) => Promise<Buffer>;

/** Reads pages, of one site with `pause` milliseconds after each request before the next one. */
export function politeGet({ largest = 30_000_000, pause = 1_000 } = {}): Get {
  /** By the host, when the latest request to it ended. */
  const turns = new Map<string, Promise<number | null>>();
  return (url, limit) => {
    const { hostname } = new URL(url);
    const answer = (turns.get(hostname) ?? Promise.resolve(null)).then(async (ended) => {
      // Waited only once another request is made, so that a pause never keeps a process running.
      const left = ended === null ? 0 : Math.min(ended + pause - Date.now(), pause);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
      return read(url, hostname, limit?.largest ?? largest);
    });
    turns.set(
      hostname,
      answer.then(
        () => Date.now(),
        () => Date.now(),
      ),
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
