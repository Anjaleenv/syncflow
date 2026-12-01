import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://syncflow-red.vercel.app";
const description =
  "Sketch together, meet face to face, and keep every idea connected with SyncFlow's shared whiteboards, video meetings, and team chat.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "SyncFlow — Shared Whiteboards & Video Meetings",
  description,
  openGraph: {
    type: "website",
    siteName: "SyncFlow",
    title: "SyncFlow — Your ideas. Your team. In sync.",
    description,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "SyncFlow — Your ideas. Your team. In sync.",
    description,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "SyncFlow — shared whiteboards, video meetings, and team chat.",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased transition-colors duration-200">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
