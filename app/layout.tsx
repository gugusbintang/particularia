import type { Metadata } from "next";
import { Archivo, Spline_Sans_Mono } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-sans" });
const mono = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "Particularia: biaya tukar Stellar yang sebenarnya", template: "%s · Particularia" },
  description: "Tempel hash transaksi Stellar, lalu lihat biaya totalnya dalam dolar: selisih kurs ditambah potongan ke akun lain.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${archivo.variable} ${mono.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/">Particularia</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
