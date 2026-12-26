// Sites whose pages are not read: their terms or robots.txt keep us out, or what they allow is not
// settled. See docs/sources.md.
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
];

/** Whether a host is one of them, or under one. */
export function refusedHost(hostname: string): boolean {
  const labels = hostname.toLowerCase().split(".");
  while (labels.at(-1) === "") labels.pop();
  const host = labels.join(".");
  if (sites.some((site) => host === site || host.endsWith(`.${site}`))) return true;
  // Eventbrite has a domain in many countries, such as eventbrite.co.uk.
  return labels.slice(0, -1).includes("eventbrite");
}
