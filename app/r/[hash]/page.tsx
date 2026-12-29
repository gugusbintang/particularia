import type { Metadata } from "next";
import { HashForm } from "@/components/hash-form.tsx";
import { ReceiptLoader } from "@/components/receipt-loader.tsx";
import { displayNumber, displayUsd } from "@/lib/format.ts";
import { INVALID_HASH_MESSAGE, parseHash } from "@/lib/hash.ts";
import { LABEL_TEXT } from "@/lib/labels.ts";
import { getQuote } from "@/lib/quote.ts";

type Props = { params: Promise<{ hash: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const title = await receiptTitle((await params).hash);
  return { title, openGraph: { title }, robots: { index: false } };
}

/** Pratinjau tautan boleh gagal; pesan galatnya ditampilkan oleh isi halaman. */
async function receiptTitle(input: string): Promise<string> {
  const hash = parseHash(input);
  if (!hash) return "Struk";
  try {
    const { label, costUsd, costPercent } = await getQuote(hash);
    return `${LABEL_TEXT[label]}: biaya total ${displayUsd(costUsd)} (${displayNumber(costPercent, 2, 2)}%)`;
  } catch {
    return "Struk belum bisa dinilai";
  }
}

export default async function ReceiptPage({ params }: Props) {
  const hash = parseHash((await params).hash);
  if (hash) return <ReceiptLoader hash={hash} />;
  return (
    <div className="notice paper">
      <h1>Hash tidak dikenali</h1>
      <p>{INVALID_HASH_MESSAGE}</p>
      <HashForm />
    </div>
  );
}
