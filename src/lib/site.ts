export const siteName = "Meetup Browser";
export const siteDescription =
  "Find meetups and conferences on software, AI, blockchain, security, marketing, sales and startups.";

/** "/repository-name" on github.io, empty on an address of its own. */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** The full address of the site, which previews on other sites need. */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";

/**
 * Other sites of the same owner can read what this one stores: those in the other folders of the
 * address, and on github.io also when this one is at the top. An unknown address counts as shared.
 */
export const isShared = (path: string, address: string) =>
  path !== "" || address === "" || /\.github\.io(\/|$)/.test(address);
export const isSharedAddress = isShared(basePath, siteUrl);
