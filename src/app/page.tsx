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
      <section aria-labelledby="sources" className="mt-12 text-sm text-muted">
        <h2 id="sources" className="text-base text-ink">
          Sources
        </h2>
        <p className="mt-2">We shortened the texts and put them in one form. Thank you to:</p>
        <ul className="mt-2 flex flex-col gap-1">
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
      </section>
    </Shell>
  );
}
