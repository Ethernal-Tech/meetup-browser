import type { Metadata } from "next";
import { Library } from "@/components/books/library";
import { Shell } from "@/components/shell";
import { bookSources } from "@/lib/books/sources";

export const metadata: Metadata = { title: "Free books" };

/** The licence of each source that has one for all of it. */
const licenceAt = "https://creativecommons.org/licenses/by/4.0/";

const thanks = (
  <>
    <p className="max-w-[70ch]">
      No book is kept on this site. Each link leads to where the book is published, and each book has its own licence. We
      shortened the texts and put them in one form. Thank you to:
    </p>
    <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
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
  </>
);

export default function LibraryPage() {
  return (
    <Shell sources={thanks} tab="library">
      <h1 className="title">Free books</h1>
      <p className="mt-2 mb-6 max-w-[70ch] text-muted">
        Complete books on the topics of the events, free to read at their sources.
      </p>
      <Library />
    </Shell>
  );
}
