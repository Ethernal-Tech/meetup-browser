import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <Shell>
      <div className="flex max-w-[70ch] flex-col gap-3 [&_h2]:mt-4 [&_h2]:text-lg">
        <h1 className="title">Privacy</h1>
        <p>
          This site is only files on GitHub Pages: there is no server of ours. The list works without a key, and until
          you send a question, nothing goes to Google.
        </p>

        <h2>What goes to Google, and when</h2>
        <p>
          Only when you send a question in “Ask AI”. Your browser then sends it straight to Google&apos;s Gemini, with
          your own key. With each question go:
        </p>
        <ul className="list-disc pl-5">
          <li>the question, and the earlier questions and answers of the conversation;</li>
          <li>the list of upcoming events of this site;</li>
          <li>the filters that are on, and which picked events the list shows;</li>
          <li>today&apos;s date, and the rules that the AI is given.</li>
        </ul>
        <p>
          The site adds nothing about your location or your device. As with every request of a browser, Google sees your
          IP address.
        </p>
        <p>
          Questions are sent with <code>store: false</code>, which asks Google not to keep them and their answers for
          later requests.
        </p>

        <h2>What Google may do with it</h2>
        <p>
          With a free key, Google may use your questions and the answers to improve its products, and people may read
          them. In the European Economic Area, Switzerland and the United Kingdom this is not so: there the rules of paid
          use apply. Do not put into a question what you would not want others to read.
        </p>
        <p>
          Google offers the Gemini API for professional and business use.{" "}
          <a className="text-link underline" href="https://ai.google.dev/gemini-api/terms" rel="noopener noreferrer">
            Google&apos;s terms
          </a>{" "}
          say the rest.
        </p>

        <h2>Your key</h2>
        <p>
          The key goes only to Google. While this site shares its address with other sites, as on github.io or under a
          path, the key is kept only in the memory of the open page, and is gone after a reload. On an address of its own
          it is kept for the tab, or on your device when you ask for that. “Remove the key” forgets it.
        </p>

        <h2>What your browser keeps</h2>
        <p>
          While this site shares its address, other sites of the same owner can read what your browser keeps here, such
          as the theme that you chose. The conversation is not kept: it is gone when you reload or leave the page.
        </p>

        <p className="mt-4">
          <Link className="btn" href="/">
            All events
          </Link>
        </p>
      </div>
    </Shell>
  );
}
