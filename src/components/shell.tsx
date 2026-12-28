import Link from "next/link";
import type { ReactNode } from "react";
import { basePath, siteName } from "@/lib/site";
import { Tabs, type Tab } from "./tabs";
import { ThemeSwitch } from "./theme-switch";

const width = "mx-auto w-full max-w-[120rem] px-4 sm:px-6 lg:px-10";

/** Page frame: header with the logo, the content, and who made it. */
export function Shell({
  children,
  floating = false,
  tab,
}: {
  children: ReactNode;
  /** The part of the site that this page is, if it is one of the tabs. */
  tab?: Tab;
  /** Whether a button floats at the bottom right of this page. */
  floating?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className={`${width} flex flex-wrap items-center justify-between gap-x-2 gap-y-2 py-3 sm:gap-x-4`}>
          <Link href="/" className="flex items-center gap-2 sm:gap-3">
            {/* Both are here and the style shows one, so that the logo follows the chosen theme. */}
            {(["dark", "light"] as const).map((ink) => (
              // A small drawing in a static export: there is nothing to make smaller.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={ink}
                className={`logo-${ink} h-7 w-auto sm:h-10`}
                src={`${basePath}/brand/logo-${ink}.svg`}
                alt="Ethernal"
                width={118}
                height={40}
              />
            ))}
            <span className="flex h-7 items-center border-l border-current/40 pl-2 text-sm sm:pl-3 sm:text-lg leading-none font-semibold whitespace-nowrap">
              {siteName}
            </span>
          </Link>
          {/* Beside the name from `sm` up; a phone has a line of their own for them. */}
          {tab && <Tabs current={tab} className="max-sm:order-last max-sm:w-full sm:mr-auto sm:ml-4" />}
          <ThemeSwitch />
        </div>
      </header>
      {/* Ahead of the content, so that the keyboard reaches the button early. */}
      {floating && <div id="floating" />}
      <main className="@container flex-1">
        <div className={`${width} py-8`}>{children}</div>
      </main>
      <footer className="mt-16 border-t border-line text-sm text-muted">
        {/* Room for the button at the end of the page, so that it covers nothing there. */}
        <p className={`${width} pt-6 ${floating ? "pb-[calc(5.5rem+var(--ask-lift))]" : "pb-6"}`}>
          Made by Ethernal. Events belong to their organisers and books to their authors: check the details at the
          source.{" "}
          <Link href="/privacy/" className="text-link underline">
            Privacy
          </Link>
        </p>
      </footer>
    </div>
  );
}
