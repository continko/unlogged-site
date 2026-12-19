import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "unlogged.site",
    template: "%s · unlogged.site",
  },
  description:
    "Zero logs. Ephemeral 1-on-1 text chat that disappears the moment you leave.",
  metadataBase: new URL("https://unlogged.site"),
  icons: {
    icon: "/icon.svg",
  },
  openGraph: {
    title: "unlogged.site",
    description:
      "Zero logs. Ephemeral 1-on-1 text chat that disappears the moment you leave.",
    url: "https://unlogged.site",
    siteName: "unlogged.site",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "unlogged.site",
    description:
      "Zero logs. Ephemeral 1-on-1 text chat that disappears the moment you leave.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}