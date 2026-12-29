import Link from "next/link";
import type { ReactNode } from "react";
import { displayNumber, displayTime, displayUsd, shorten } from "@/lib/format.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";
import type { ReceiptData } from "./receipt-loader.tsx";
import { ShareActions } from "./share-actions.tsx";

const EXPLORER = "https://stellar.expert/explorer";

export function Receipt({ data, lang }: { data: ReceiptData; lang: Lang }) {
  const text = TEXT[lang];
  const { sent, received, fairAmount, toOthers, recipient, price, anchor, label } = data;
  return (
    <article className="paper receipt">
      <p className="receipt-brand">Particularia</p>
      <p className="receipt-meta">
        {displayTime(lang, data.createdAt)}
        <br />
        <a href={`${EXPLORER}/public/tx/${data.hash}`}>{shorten(data.hash)}</a>
      </p>

      <h1>
        <span>{text.totalCost}</span>
        <b>{displayUsd(lang, data.costUsd)}</b>
        <span>{displayNumber(lang, data.costPercent, 2, 4)}% {text.ofFairValue}</span>
      </h1>
      <p className={`stamp ${label}`}>{text.labels[label]}</p>
      <p className="receipt-note">{text.labelNotes[label]}</p>

      <Rows title={text.details}>
        <Row name={text.totalSent} value={money(lang, sent)} />
        {toOthers.map((transfer) => (
          <Row
            key={`${transfer.account}${transfer.amount}`}
            name={
              <>
                {text.sentToOthers}
                <small>{shorten(transfer.account)}{`, ${text.includedInTotal}`}</small>
              </>
            }
            value={money(lang, transfer)}
          />
        ))}
        <Row name={text.fairValue} value={money(lang, { asset: received.asset, amount: fairAmount })} />
        <Row
          name={
            <>
              {text.received}
              {recipient && <small>{text.receivedBy} {shorten(recipient)}</small>}
            </>
          }
          value={money(lang, received)}
        />
      </Rows>

      <Rows title={`${text.rate}, ${received.asset} ${text.per} ${sent.asset}`}>
        <Row name={text.yourRate} value={rate(lang, received.amount, sent.amount)} />
        <Row name={text.referenceRate} value={rate(lang, fairAmount, sent.amount)} />
        {data.range.length > 1 && <Row name={text.costRange} value={data.range.map((p) => `${displayNumber(lang, p, 2, 4)}%`).join(" – ")} />}
        <Row name={text.networkFee} value={money(lang, { asset: "XLM", amount: data.networkFee })} />
      </Rows>

      <Rows title={text.priceSource}>
        <Row name="Reflector" value={displayTime(lang, new Date(price.tick * 1000).toISOString())} />
        {price.proofTx && (
          <Row name={text.priceProof} value={<a href={`${EXPLORER}/public/tx/${price.proofTx}`}>{shorten(price.proofTx)}</a>} />
        )}
        <Row name={text.anchors[anchor.state]} value={<a href={`${EXPLORER}/testnet/contract/${anchor.contractId}`}>{shorten(anchor.contractId)}</a>} />
      </Rows>

      <p className="receipt-note">{text.outsideStellar}</p>
      <ShareActions hash={data.hash} lang={lang} />
      <Link href="/" className="again">
        {text.checkAnother}
      </Link>
    </article>
  );
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rows">
      <h2>{title}</h2>
      <dl>{children}</dl>
    </section>
  );
}

function Row({ name, value }: { name: ReactNode; value: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function money(lang: Lang, { asset, amount }: { asset: string; amount: string }) {
  return `${displayNumber(lang, amount, 2)}\u00a0${asset}`;
}

function rate(lang: Lang, received: string, sent: string) {
  return displayNumber(lang, String(Number(received) / Number(sent)), 6, 6);
}
