import type { Metadata } from "next";
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "La Bible du Savoir",
  description:
    "Des premiers nombres aux grandes connaissances — un chemin que tout le monde peut suivre. Un livre libre de 33 chapitres, à télécharger en PDF ou en EPUB.",
  keywords: [
    "La Bible du Savoir",
    "livre",
    "apprendre",
    "mathématiques",
    "culture générale",
    "téléchargement",
    "PDF",
    "EPUB",
  ],
  authors: [{ name: "La Bible du Savoir" }],
  openGraph: {
    title: "La Bible du Savoir",
    description:
      "Des premiers nombres aux grandes connaissances — un chemin que tout le monde peut suivre.",
    locale: "fr_FR",
    type: "website",
    siteName: "La Bible du Savoir",
  },
  twitter: {
    card: "summary_large_image",
    title: "La Bible du Savoir",
    description:
      "Des premiers nombres aux grandes connaissances — un chemin que tout le monde peut suivre.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
