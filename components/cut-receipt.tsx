import { isSupported, type AssetRef } from "@/lib/assets.ts";
import { displayCutPercent, displayCutUsd, displayNumber, shorten } from "@/lib/format.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";
import type { CutQuote } from "@/lib/quote.ts";
import { PriceRows, ReceiptFooter, ReceiptHeader, Row, Rows } from "./receipt-parts.tsx";

export function CutReceipt({ data, lang }: { data: CutQuote; lang: Lang }) {
  const text = TEXT[lang];
  const { sent, received, toOthers, cutPercent, cutUsd, networkFee, price } = data;
  return (
    <article className="paper receipt">
      <ReceiptHeader data={data} lang={lang} />

      <h1>
        <span>{text.cutTitle}</span>
        <b className="cut-amount">
          <span>{displayCutPercent(lang, cutPercent)}</span>
          {cutUsd !== null && <span> · {displayCutUsd(lang, cutUsd)}</span>}
        </b>
      </h1>
      <p className="stamp unrated">{text.rateNotChecked}</p>
      <p className="receipt-note">{text.rateNotCheckedNote}</p>

      <Rows title={text.details}>
        <Row name={text.totalSent} value={<AssetAmount value={sent} lang={lang} />} />
        {toOthers.map((transfer, index) => (
          <Row
            key={index}
            name={
              <>
                {text.sentToOthers}
                <small>
                  {shorten(transfer.account)}, {text.includedInTotal}
                </small>
              </>
            }
            value={<AssetAmount value={transfer} lang={lang} />}
          />
        ))}
        <Row name={text.received} value={<AssetAmount value={received} lang={lang} />} />
        <Row name={text.networkFee} value={<AssetAmount value={{ asset: "XLM", issuer: null, amount: networkFee }} lang={lang} />} />
      </Rows>

      {price && (
        <Rows title={text.priceSource}>
          <PriceRows price={price} lang={lang} />
        </Rows>
      )}
      <ReceiptFooter hash={data.hash} lang={lang} />
    </article>
  );
}

/** Unsupported assets show their issuer, because anyone can issue a token called "USDC". */
function AssetAmount({ value, lang }: { value: AssetRef & { amount: string }; lang: Lang }) {
  const amount = `${displayNumber(lang, value.amount, 2)}\u00a0${value.asset}`;
  if (value.issuer === null || isSupported(value)) return amount;
  return (
    <>
      {amount} <span className="issuer">· {shorten(value.issuer)}</span>
    </>
  );
}
