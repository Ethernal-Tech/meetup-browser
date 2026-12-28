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
          <li>when you ask by voice, the recording of what you say;</li>
          <li>the list of upcoming events of this site;</li>
          <li>the filters that are on, and which picked events the list shows;</li>
          <li>which upcoming events you saved to “My list”, if you did;</li>
          <li>what you saved under “About you”, if you did;</li>
          <li>today&apos;s date, and the rules that the AI is given;</li>
          <li>the name of the model that answers.</li>
        </ul>
        <p>
          The microphone is used only while you record, and “Cancel” sends nothing. The recording goes to Google with the
          question, is kept only in the memory of the open page and is dropped after the answer. The conversation then
          holds the words that Google says it heard. While this site shares its address, the permission that you give for
          the microphone also covers the other sites at this address.
        </p>
        <p>
          The site sends no location and nothing about your device. The days of the events and today&apos;s date are
          counted in your time zone, which what is sent can show. Google sees what any request of a browser carries, such
          as your IP address and your browser.
        </p>
        <p>
          Questions are sent with <code>store: false</code>, which asks Google not to keep them and their answers for
          later requests. When Google is busy, the same question is sent once more after a few seconds.
        </p>

        <h2>What Google may do with it</h2>
        <p>
          With a free key, Google may use your questions and the answers to improve its products, and people may read
          them. In the European Economic Area, Switzerland and the United Kingdom Google does not use your questions and
          answers to improve its products, but it still keeps them for a limited time to detect misuse, and its staff may
          look at what is flagged. With a key of a project with billing Google does not use your questions and answers to
          improve its products either. Do not put into a question, or under “About you”, what you would not want others to read.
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
          path, the key is kept only in the memory of the open page, and is gone when you reload or close the page. On an
          address of its own it is kept for the tab, or on your device when you ask for that, and “Remove the key” forgets
          it in this tab and removes the copy saved on your device. Another open tab can keep it until you close that tab.
        </p>
        <p>If your browser offers to save the key as a password, decline.</p>

        <h2>What your browser keeps</h2>
        <p>
          While this site shares its address, other sites of the same owner can read and change what your browser keeps
          here, such as the theme that you chose. The conversation is not kept: it is gone when you reload or close the
          page, or go to another page of this site.
        </p>
        <p>
          What you save under “About you” is kept in this browser, on your device, also after you close the page. “Forget”
          there removes it. Earlier answers may still repeat it until you close those conversations or reload the page. A
          browser that refuses to keep it holds it only while the page is open.
        </p>

        <p>
          The events that you save with a star, “My list”, are kept in this browser, on your device, also after you close
          the page. Remove the star to forget one. A calendar file is made in your browser and sent nowhere.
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
