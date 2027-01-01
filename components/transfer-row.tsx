import type { ReactNode } from "react";
import { FEE_ACCOUNT, FEE_PAGE_URL, type CutMatch, type PublishedFee } from "@/lib/fee-match.ts";
import { displayNumber, shorten } from "@/lib/format.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";

type Props = { account: string; value: ReactNode; cutMatch: CutMatch | null; lang: Lang };

/** One transfer to another account, with an explanation only when its percentage matches a published fee. */
export function TransferRow({ account, value, cutMatch, lang }: Props) {
  const text = TEXT[lang];
  return (
    <div className="transfer">
      <dt>
        {text.sentToOthers}
        <small>
          {shorten(account)}, {text.includedInTotal}
        </small>
      </dt>
      <dd>{value}</dd>
      {cutMatch && account === FEE_ACCOUNT && (
        <dd className="cut-match">
          {text.cutMatch[FEE_KIND[cutMatch.fee]].replace("{fee}", `${displayNumber(lang, cutMatch.fee)}%`)}{" "}
          {cutMatch.basis === "swap" && `${text.cutMatchOfSwap} `}
          <a href={FEE_PAGE_URL}>{text.feePage}</a>
        </dd>
      )}
    </div>
  );
}

const FEE_KIND: Record<PublishedFee, keyof (typeof TEXT)["en"]["cutMatch"]> = {
  "15": "reported",
  "1": "standard",
  "0.8": "standard",
  "0.6": "standard",
  "0.5": "standard",
  "0.4": "discounted",
  "0.3": "discounted",
  "0.25": "discounted",
};
