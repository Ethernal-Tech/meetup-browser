import { EventBrowser } from "@/components/events/event-browser";
import { Shell } from "@/components/shell";
import { siteDescription } from "@/lib/site";
import { sources } from "@/lib/sources/catalog";

export default function Page() {
  return (
    <Shell floating tab="events">
      <EventBrowser>
        <h1 className="title">Meetups and conferences</h1>
        <p className="mt-2 mb-6 max-w-[70ch] text-muted">{siteDescription}</p>
      </EventBrowser>
      {/* Closed, so that the thanks and the licences take one line under the list. */}
      <section aria-labelledby="sources" className="mt-12 text-sm text-muted">
        <details>
          <summary className="min-h-10 cursor-pointer content-center">
            <h2 id="sources" className="inline text-base text-ink">
              Sources
            </h2>
          </summary>
          <p className="mt-2">We shortened the texts and put them in one form. Thank you to:</p>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {Object.entries(sources)
              // Our own list is no one to thank.
              .filter(([id]) => id !== "local")
              .map(([, { name, url, licence }]) => (
                <li key={name}>
                  <a className="text-link underline" href={url} rel="noopener noreferrer">
                    {name}
                  </a>
                  {licence && (
                    <>
                      {", "}
                      <a className="text-link underline" href={licence.url} rel="noopener noreferrer">
                        {licence.name} licence
                      </a>
                    </>
                  )}
                </li>
              ))}
          </ul>
        </details>
      </section>
    </Shell>
  );
}
