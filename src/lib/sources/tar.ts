import { gunzipSync } from "node:zlib";

const BLOCK = 512;
const LARGEST = 200_000_000;

/**
 * The texts of the wanted files in a packed repository of GitHub, by their path in it. Nothing is
 * written to the disk, so a hostile path or link leads nowhere.
 */
export function filesOfTar(packed: Uint8Array, wanted: (path: string) => boolean): Map<string, string> {
  const tar = gunzipSync(packed, { maxOutputLength: LARGEST });
  const files = new Map<string, string>();
  let longName: string | undefined;
  for (let at = 0; at + BLOCK <= tar.length && tar[at] !== 0; ) {
    const field = (from: number, length: number) =>
      tar.toString("utf8", at + from, at + from + length).split("\0")[0]!;
    const size = parseInt(field(124, 12), 8);
    if (!Number.isInteger(size) || size < 0) throw new Error("the packed files are damaged");
    const type = field(156, 1);
    const body = tar.subarray(at + BLOCK, at + BLOCK + size).toString("utf8");
    // A long path stands in an entry of its own, before the file.
    if (type === "x") longName = /(?:^|\n)\d+ path=([^\n]+)\n/.exec(body)?.[1];
    else {
      const prefix = field(345, 155);
      const name = longName ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100));
      longName = undefined;
      // The first folder has the name of the repository and the branch.
      const path = name.slice(name.indexOf("/") + 1);
      if ((type === "0" || type === "") && wanted(path)) files.set(path, body);
    }
    at += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
  }
  return files;
}
