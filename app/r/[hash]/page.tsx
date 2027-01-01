import type { Metadata } from "next";
import { headers } from "next/headers";
import { HashForm } from "@/components/hash-form.tsx";
import { ReceiptLoader } from "@/components/receipt-loader.tsx";
import { displayCutPercent, displayCutUsd, displayNumber, displayUsd } from "@/lib/format.ts";
import { parseHash } from "@/lib/hash.ts";
import { langFrom, TEXT, type Lang } from "@/lib/i18n.ts";
import { getQuote } from "@/lib/quote.ts";

type Props = { params: Promise<{ hash: string }> };

async function requestLang() {
  return langFrom((await headers()).get("accept-language"));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const title = await receiptTitle((await params).hash, await requestLang());
  return { title, openGraph: { title }, robots: { index: false } };
}

/** The link preview may fail; the page body shows the error message. */
async function receiptTitle(input: string, lang: Lang): Promise<string> {
  const text = TEXT[lang];
  const hash = parseHash(input);
  if (!hash) return text.receipt;
  try {
    const quote = await getQuote(hash);
    if (quote.kind === "cut_only") {
      const dollars = quote.cutUsd === null ? "" : ` (${displayCutUsd(lang, quote.cutUsd)})`;
      return `${displayCutPercent(lang, quote.cutPercent)} ${text.cutTitle.toLowerCase()}${dollars}`;
    }
    const { label, costUsd, costPercent } = quote;
    return `${text.labels[label]}: ${text.totalCost.toLowerCase()} ${displayUsd(lang, costUsd)} (${displayNumber(lang, costPercent, 2, 2)}%)`;
  } catch {
    return text.receiptUnavailable;
  }
}

export default async function ReceiptPage({ params }: Props) {
  const hash = parseHash((await params).hash);
  const lang = await requestLang();
  if (hash) return <ReceiptLoader key={hash} hash={hash} lang={lang} />;
  return (
    <div className="notice paper">
      <h1>{TEXT[lang].errorTitles.INVALID_HASH}</h1>
      <p>{TEXT[lang].errors.INVALID_HASH}</p>
      <HashForm lang={lang} />
    </div>
  );
}
