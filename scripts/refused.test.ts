import { expect, test } from "vitest";
import { refusedHost } from "./refused";

test("knows the refused sites", () => {
  const sites = [
    "meetup.com",
    "luma.com",
    "lu.ma",
    "infosec-conferences.com",
    "gdg.community.dev",
    "startupgrind.com",
    "aitinkerers.org",
    "startit.rs",
    "ethereum.org",
    "guerrillabuzz.com",
    "online.marketing",
    "cryptonomads.org",
    "therecursive.com",
    "fi.co",
    "dev.events",
    "eventbrite.com",
    "eventbrite.co.uk",
    "eventbrite.de",
    "eventbrite.com.au",
  ];
  for (const site of sites) {
    for (const host of [site, `www.${site}`, `a.b.${site}`, `${site}.`, `WWW.${site.toUpperCase()}..`]) {
      expect(refusedHost(host), host).toBe(true);
    }
  }
  for (const host of [
    "notmeetup.com",
    "meetup.com.example.org",
    "community.dev",
    "notfi.co",
    "myeventbrite.com",
    "eventbrite",
    "ethereum.org.rs",
    "example.com",
  ]) {
    expect(refusedHost(host), host).toBe(false);
  }
});
