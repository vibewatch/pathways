import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const newsreader = localFont({
  src: "../public/fonts/newsreader-regular.ttf",
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pathways - An open collection",
  description: "Explore an endless mirrored gallery of 821 public-domain images. Wander, discover, and play with the connections between them.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={newsreader.variable}>{children}</body></html>;
}
