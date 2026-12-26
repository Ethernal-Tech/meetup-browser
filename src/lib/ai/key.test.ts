import { afterEach, describe, expect, test, vi } from "vitest";

const made = "made-up-key-for-tests-0001";
const name = "meetup-gemini-key";

function fakeStorage(stored?: string) {
  const held = new Map<string, string>(stored ? [[name, stored]] : []);
  return {
    held,
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
}

const refuse = (): never => {
  throw new Error("blocked");
};
const blocked = { getItem: refuse, setItem: refuse, removeItem: refuse };

/** The module as the page of that build would have it, with these storages of the browser. */
async function load(path: string, address: string, local: object = fakeStorage(), session: object = fakeStorage()) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", path);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", address);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  return import("./key");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const own = "https://meetups.example.com";

describe("the visitor's key", () => {
  test("when a key may be stored", async () => {
    const { isShared } = await load("", own);
    expect(isShared("", own)).toBe(false);
    expect(isShared("/meetup-browser", own)).toBe(true);
    expect(isShared("", "")).toBe(true);
    expect(isShared("", "https://x.github.io/a")).toBe(true);
    expect(isShared("", "https://X.GitHub.io")).toBe(true);
    expect(isShared("", "https://github.io")).toBe(true);
    expect(isShared("", "https://github.io.example.com")).toBe(false);
    expect(isShared("", "not an address")).toBe(true);
  });

  test("where a key is kept", async () => {
    const local = fakeStorage();
    const session = fakeStorage();
    const key = await load("", own, local, session);

    expect(key.saveKey(made, false)).toBe(true);
    expect([...session.held]).toEqual([[name, made]]);
    expect(local.held.size).toBe(0);
    expect(key.currentKey()).toBe(made);

    expect(key.saveKey(made, true)).toBe(true);
    expect([...local.held]).toEqual([[name, made]]);
    expect(session.held.size).toBe(0);

    key.forgetKey();
    expect(local.held.size + session.held.size).toBe(0);
    expect(key.currentKey()).toBeNull();

    // After a reload, what the browser kept is the key.
    expect((await load("", own, fakeStorage(made))).currentKey()).toBe(made);
    expect((await load("", own, fakeStorage(), fakeStorage(made))).currentKey()).toBe(made);

    // A shared address removes a stored one.
    const stored = [fakeStorage(made), fakeStorage(made)] as const;
    const shared = await load("/meetup-browser", own, ...stored);
    expect(shared.currentKey()).toBeNull();
    expect(stored[0].held.size + stored[1].held.size).toBe(0);
    expect(shared.saveKey(made, true)).toBe(true);
    expect(stored[0].held.size + stored[1].held.size).toBe(0);
    expect(shared.currentKey()).toBe(made);
  });

  test("a key of another form is not kept", async () => {
    const local = fakeStorage();
    const session = fakeStorage();
    const key = await load("", own, local, session);
    for (const wrong of ["", "a".repeat(19), "a".repeat(201), `${made} x`, `${made}\n`, `${made}č`]) {
      expect(key.saveKey(wrong, true)).toBe(false);
    }
    expect(local.held.size + session.held.size).toBe(0);
    expect(key.currentKey()).toBeNull();
    expect(key.saveKey("a".repeat(20), false)).toBe(true);
    expect(key.saveKey("~".repeat(200), false)).toBe(true);
  });

  test("blocked storage keeps the key in memory", async () => {
    const key = await load("", own, blocked, blocked);
    expect(key.currentKey()).toBeNull();
    expect(key.saveKey(made, true)).toBe(true);
    expect(key.currentKey()).toBe(made);
    key.forgetKey();
    expect(key.currentKey()).toBeNull();
  });
});
