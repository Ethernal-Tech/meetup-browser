// A hash lets a script of a page run, so only the scripts that Next writes may get one.
import { createHash } from "node:crypto";

const ofTheBuild = /^(self\.__next_f\.push\(|\(self\.__next_f=self\.__next_f\|\|\[\]\)\.push\(|\(globalThis\["TURBOPACK"\])/;

/** The `script-src` entries of the scripts that stand in a page; throws on a script of someone else. */
export function hashesOf(html, name) {
  const written = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes]) => !/\ssrc=/.test(attributes))
    .map(([, , text]) => text);
  if (written.some((text) => !ofTheBuild.test(text))) throw new Error(`${name} has a script that is not of the build`);
  return written.map((text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`);
}
