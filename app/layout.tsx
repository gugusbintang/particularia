import type { Metadata } from "next";
import { Archivo, Spline_Sans_Mono } from "next/font/google";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { langFrom, TEXT } from "@/lib/i18n.ts";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-sans" });
const mono = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-mono" });

async function requestLang() {
  return langFrom((await headers()).get("accept-language"));
}

export async function generateMetadata(): Promise<Metadata> {
  const text = TEXT[await requestLang()];
  return {
    metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
    title: { default: text.siteTitle, template: "%s · Particularia" },
    description: text.siteDescription,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await requestLang()} className={`${archivo.variable} ${mono.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/">Particularia</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
