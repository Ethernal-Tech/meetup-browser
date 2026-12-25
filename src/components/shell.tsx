import Link from "next/link";
import type { ReactNode } from "react";
import { basePath, siteName } from "@/lib/site";

const width = "mx-auto w-full max-w-[120rem] px-4 sm:px-6 lg:px-10";

/** Page frame: header with the logo, the content, and who made it. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className={`${width} flex items-center py-3`}>
          <Link href="/" className="flex items-center gap-3">
            <picture>
              <source
                srcSet={`${basePath}/brand/logo-light.svg`}
                media="(prefers-color-scheme: dark)"
              />
              <img src={`${basePath}/brand/logo-dark.svg`} alt="Ethernal" width={118} height={40} />
            </picture>
            <span className="flex h-7 items-center border-l border-current/40 pl-3 text-lg leading-none font-semibold whitespace-nowrap">
              {siteName}
            </span>
          </Link>
        </div>
      </header>
      <main className="@container flex-1">
        <div className={`${width} py-8`}>{children}</div>
      </main>
      <footer className="mt-16 border-t border-line text-sm text-muted">
        <p className={`${width} py-6`}>
          Made by Ethernal. Events belong to their organisers: check the details on their own page.
        </p>
      </footer>
    </div>
  );
}
