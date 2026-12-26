/** The files are ours, but an address must never run a script. */
export const linkOf = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);
