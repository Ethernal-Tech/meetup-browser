// The rules of robots.txt, RFC 9309. The file is written by others, so no regular expression is built
// from it, and none runs over the whole of it.

interface Rule {
  allow: boolean;
  pattern: string;
}

/**
 * One form for a rule and a path, so that an address cannot be written so that a rule does not see it:
 * a letter, a digit or one of "-._~" stands as itself, and what is not printable ASCII is encoded.
 */
const encoded = (text: string) =>
  text.replace(/%[0-9a-f]{2}|[^!-~]+/gi, (found) => {
    if (!found.startsWith("%")) {
      return Array.from(Buffer.from(found), (byte) => `%${byte.toString(16).padStart(2, "0").toUpperCase()}`).join("");
    }
    const char = String.fromCharCode(parseInt(found.slice(1), 16));
    return /[a-z0-9._~-]/i.test(char) ? char : found.toUpperCase();
  });

/** The rules of the groups that name the agent, else of those for everyone. */
function rulesFor(robotsTxt: string, name: string): Rule[] {
  const ours: Rule[] = [];
  const everyones: Rule[] = [];
  let named = false;
  let forUs = false;
  let forEveryone = false;
  /** A name after a rule begins a new group, and one after a name belongs to the same. */
  let ruled = false;
  for (const line of robotsTxt.replaceAll("\r", "\n").split("\n")) {
    const hash = line.indexOf("#");
    const said = hash < 0 ? line : line.slice(0, hash);
    const colon = said.indexOf(":");
    if (colon < 0) continue;
    const key = said.slice(0, colon).trim().toLowerCase();
    const value = said.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (ruled) forUs = forEveryone = ruled = false;
      if (value === "*") forEveryone = true;
      else if (value.split("/")[0]!.trim().toLowerCase() === name) forUs = named = true;
    } else if (key === "allow" || key === "disallow") {
      ruled = true;
      // "Disallow:" with nothing forbids nothing.
      if (!value || (!forUs && !forEveryone)) continue;
      const rule = { allow: key === "allow", pattern: encoded(value) };
      if (forUs) ours.push(rule);
      if (forEveryone) everyones.push(rule);
    }
  }
  return named ? ours : everyones;
}

/** A rule tells the beginning of a path, "*" is any text and "$" at its end is the end of the path. */
function matches(pattern: string, path: string): boolean {
  const toTheEnd = pattern.endsWith("$");
  const [first = "", ...parts] = (toTheEnd ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(first)) return false;
  let at = first.length;
  const last = toTheEnd ? parts.pop() : undefined;
  // The first place of each part leaves the most room for those that follow.
  for (const part of parts) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  if (!toTheEnd) return true;
  if (last === undefined) return at === path.length;
  return path.length - last.length >= at && path.endsWith(last);
}

/** Whether `agent`, such as `event-list-reader/1.0`, may read the path. */
export function allowedByRobots(robotsTxt: string, pathAndQuery: string, agent: string): boolean {
  const path = encoded(pathAndQuery);
  let longest = -1;
  let allowed = true;
  for (const { allow, pattern } of rulesFor(robotsTxt, agent.split("/")[0]!.toLowerCase())) {
    // The longest rule wins, and Allow on a tie.
    if (pattern.length < longest || (pattern.length === longest && !allow)) continue;
    if (!matches(pattern, path)) continue;
    longest = pattern.length;
    allowed = allow;
  }
  return allowed;
}
