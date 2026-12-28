import type { Metadata } from "next";
import { Library } from "@/components/books/library";
import { Shell } from "@/components/shell";
import { bookSources } from "@/lib/books/sources";

export const metadata: Metadata = { title: "Free books" };

/** The licence of each source that has one for all of it. */
const licenceAt = "https://creativecommons.org/licenses/by/4.0/";

export default function LibraryPage() {
  return (
    <Shell tab="library">
      <h1 className="title">Free books</h1>
      <p className="mt-2 mb-6 max-w-[70ch] text-muted">
        Complete books on the topics of the events, free to read at their sources.
      </p>
      <Library />
      <section aria-labelledby="sources" className="mt-12 text-sm text-muted">
        <h2 id="sources" className="text-base text-ink">
          Sources
        </h2>
        <p className="mt-2 max-w-[70ch]">
          No book is kept on this site. Each link leads to where the book is published, and each book has its own licence.
          We shortened the texts and put them in one form. Thank you to:
        </p>
        <ul className="mt-2 flex flex-col gap-1">
          {Object.values(bookSources).map(({ name, url, licence }) => (
            <li key={name}>
              <a className="text-link underline" href={url} rel="noopener noreferrer">
                {name}
              </a>
              {licence && (
                <>
                  {", "}
                  <a className="text-link underline" href={licenceAt} rel="noopener noreferrer">
                    {licence} licence
                  </a>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
