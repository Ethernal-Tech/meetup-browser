import type { Metadata } from "next";
import { Geologica } from "next/font/google";
import type { ReactNode } from "react";
import { basePath, siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

// Its corners can be cut sharp. Grants Assistant uses it too.
const geologica = Geologica({ subsets: ["latin", "latin-ext"], axes: ["SHRP"], variable: "--font-geologica" });

export const metadata: Metadata = {
  title: { default: siteName, template: `%s | ${siteName}` },
  description: siteDescription,
  ...(siteUrl && {
    openGraph: { title: siteName, description: siteDescription, type: "website", url: `${siteUrl}/` },
  }),
  icons: { icon: `${basePath}/brand/icon.svg` },
  // Until it is announced.
  robots: { index: false, follow: false },
};

// scripts/policy.mjs adds the security policy to the finished pages.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script of the theme sets `data-theme` before React starts.
    <html lang="en" className={geologica.variable} suppressHydrationWarning>
      <head>
        {/* It must have run before the first paint, and next/script would write an inline script. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src={`${basePath}/theme.js`} />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
