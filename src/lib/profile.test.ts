import { afterEach, describe, expect, test, vi } from "vitest";
import { MOST_PROFILE } from "./ai/chat";

const name = "meetup-profile";

function fakeStorage(stored?: string) {
  const held = new Map<string, string>(stored === undefined ? [] : [[name, stored]]);
  return {
    held,
    getItem: (key: string): unknown => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
}

const refuse = (): never => {
  throw new Error("blocked");
};
const blocked = { getItem: refuse, setItem: refuse, removeItem: refuse };

/** The module as a page that is loaded anew would have it, with this storage of the browser. */
async function load(storage: object = fakeStorage()) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return import("./profile");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const loneHalf = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe("the visitor's profile", () => {
  test("a profile is cut and survives a broken storage", async () => {
    const long = "p".repeat(10_000);
    const storage = fakeStorage();
    const kept = await load(storage);
    expect(kept.currentProfile()).toBe("");
    expect(kept.saveProfile(long)).toBe(true);
    expect(storage.held.get(name)).toBe("p".repeat(MOST_PROFILE));
    expect(kept.currentProfile()).toBe("p".repeat(MOST_PROFILE));
    // After a reload, and also one that something else wrote.
    expect((await load(storage)).currentProfile()).toBe("p".repeat(MOST_PROFILE));
    expect((await load(fakeStorage(long))).currentProfile()).toBe("p".repeat(MOST_PROFILE));

    for (const other of [7, { length: 3 }, true, undefined]) {
      const odd = await load({ ...fakeStorage(), getItem: () => other });
      expect(odd.currentProfile()).toBe("");
    }

    // Held for the visit, and the visitor is told.
    const broken = await load(blocked);
    expect(broken.currentProfile()).toBe("");
    expect(broken.saveProfile(long)).toBe(false);
    expect(broken.currentProfile()).toBe("p".repeat(MOST_PROFILE));
    expect(broken.forgetProfile()).toBe(false);
    expect(broken.currentProfile()).toBe("");
  });

  test("a profile is cut without half a character", async () => {
    const text = `${"p".repeat(MOST_PROFILE - 1)}😀 and more`;
    // Each is read before the next one gets another storage.
    const storage = fakeStorage();
    const saved = await load(storage);
    saved.saveProfile(text);
    const profiles = [saved.currentProfile(), storage.held.get(name)];
    profiles.push((await load(fakeStorage(text))).currentProfile());
    const held = await load(blocked);
    held.saveProfile(text);
    profiles.push(held.currentProfile());

    for (const profile of profiles) {
      expect(profile).toBe("p".repeat(MOST_PROFILE - 1));
      expect(profile).not.toMatch(loneHalf);
    }
  });

  test("an empty profile is forgotten", async () => {
    for (const empty of ["", "  \n\t "]) {
      const storage = fakeStorage();
      const profile = await load(storage);
      profile.saveProfile("I write Rust.");
      expect(storage.held.get(name)).toBe("I write Rust.");
      expect(profile.saveProfile(empty)).toBe(true);
      expect(storage.held.has(name)).toBe(false);
      expect(profile.currentProfile()).toBe("");
    }
    // Nor is a blank one that something else wrote sent.
    expect((await load(fakeStorage("   "))).currentProfile()).toBe("");
  });

  test("a refused write does not bring back the old profile", async () => {
    const storage = fakeStorage("Old words.");
    const profile = await load({ ...storage, setItem: refuse });
    expect(profile.currentProfile()).toBe("Old words.");
    expect(profile.saveProfile("New words.")).toBe(false);
    expect(profile.currentProfile()).toBe("New words.");
    // Nor after a reload.
    expect(storage.held.has(name)).toBe(false);

    expect(profile.currentUnkept()).toBe("held");

    // Also where the old one cannot be removed, which the visitor is told.
    const both = fakeStorage("Old words.");
    const stuck = await load({ ...both, setItem: refuse, removeItem: refuse });
    expect(stuck.currentUnkept()).toBeNull();
    expect(stuck.saveProfile("New words.")).toBe(false);
    expect(stuck.currentProfile()).toBe("New words.");
    expect(both.held.get(name)).toBe("Old words.");
    expect(stuck.currentUnkept()).toBe("held-old");
    // Still so after another try.
    expect(stuck.saveProfile("Newer words.")).toBe(false);
    expect(stuck.currentUnkept()).toBe("held-old");
    // Where nothing was kept, there is no old one.
    const none = await load({ ...fakeStorage(), setItem: refuse, removeItem: refuse });
    none.saveProfile("New words.");
    expect(none.currentUnkept()).toBe("held");
    // Where storage cannot be read either, there may be one.
    const unread = await load(blocked);
    unread.saveProfile("New words.");
    expect(unread.currentUnkept()).toBe("held-old");

    // Once the browser takes it again, what it keeps is what holds.
    let full = true;
    const later = fakeStorage("Old words.");
    const retried = await load({ ...later, setItem: (key: string, value: string) => (full ? refuse() : later.setItem(key, value)) });
    expect(retried.saveProfile("New words.")).toBe(false);
    full = false;
    expect(retried.saveProfile("Newer words.")).toBe(true);
    expect(retried.currentUnkept()).toBeNull();
    later.held.delete(name);
    expect(retried.currentProfile()).toBe("");
  });

  test("forget holds when storage refuses to remove", async () => {
    const storage = fakeStorage("Old words.");
    const profile = await load({ ...storage, removeItem: refuse });
    expect(profile.currentProfile()).toBe("Old words.");
    expect(profile.forgetProfile()).toBe(false);
    expect(profile.currentProfile()).toBe("");
    expect(storage.held.get(name)).toBe("Old words.");
    // A blank one that is saved forgets the same way.
    const blank = await load({ ...fakeStorage("Old words."), removeItem: refuse });
    expect(blank.saveProfile(" ")).toBe(false);
    expect(blank.currentProfile()).toBe("");
  });
});
