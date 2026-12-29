import Link from "next/link";
import type { ReactNode } from "react";
import { displayTime, shorten } from "@/lib/format.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";
import { ShareActions } from "./share-actions.tsx";

export const EXPLORER = "https://stellar.expert/explorer";

export function ReceiptHeader({ data, lang }: { data: { hash: string; createdAt: string }; lang: Lang }) {
  return (
    <>
      <p className="receipt-brand">Particularia</p>
      <p className="receipt-meta">
        {displayTime(lang, data.createdAt)}
        <br />
        <a href={`${EXPLORER}/public/tx/${data.hash}`}>{shorten(data.hash)}</a>
      </p>
    </>
  );
}

export function PriceRows({ price, lang }: { price: { tick: number; proofTx: string | null }; lang: Lang }) {
  return (
    <>
      <Row name="Reflector" value={displayTime(lang, new Date(price.tick * 1000).toISOString())} />
      {price.proofTx && (
        <Row
          name={TEXT[lang].priceProof}
          value={<a href={`${EXPLORER}/public/tx/${price.proofTx}`}>{shorten(price.proofTx)}</a>}
        />
      )}
    </>
  );
}

export function ReceiptFooter({ hash, lang }: { hash: string; lang: Lang }) {
  const text = TEXT[lang];
  return (
    <>
      <p className="receipt-note">{text.outsideStellar}</p>
      <ShareActions hash={hash} lang={lang} />
      <Link href="/" className="again">
        {text.checkAnother}
      </Link>
    </>
  );
}

export function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rows">
      <h2>{title}</h2>
      <dl>{children}</dl>
    </section>
  );
}

export function Row({ name, value }: { name: ReactNode; value: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}
