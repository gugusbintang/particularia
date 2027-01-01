import { calculateCut } from "./cost.ts";
import type { Transfer } from "./movements.ts";

/** Receives the cuts of many wallet swaps. Its owner is not proven, so only the percentage is compared. */
export const FEE_ACCOUNT = "GABPOTABC2H2KH5KEKDAQOGFDGN4XZQL47WVMH3VS72GMFCKNY345XMP";
export const FEE_PAGE_URL = "https://lobstr.freshdesk.com/support/solutions/articles/151000001165";

/** The fee page was last changed on July 24, 2026, so older transactions are not compared. */
const AS_OF = "2026-07-24";
const VALID_FROM = Date.UTC(2026, 6, 25);
/** Percent with 4 decimals, the same scale as `calculateCut`. */
const PUBLISHED_FEES = { "15": 150_000n, "1": 10_000n, "0.8": 8_000n, "0.6": 6_000n, "0.5": 5_000n, "0.4": 4_000n, "0.3": 3_000n, "0.25": 2_500n };
const TOLERANCE = 100n;

export type PublishedFee = keyof typeof PUBLISHED_FEES;
/** `total`: the cut as a share of everything sent. `swap`: as a share of the rest, when the fee was added on top. */
export type CutMatch = { fee: PublishedFee; basis: "total" | "swap"; asOf: string };

export function matchFee(createdAt: string, sent: { asset: string; amount: bigint }, toOthers: Transfer[]): CutMatch | null {
  const cuts = toOthers.filter((transfer) => transfer.account === FEE_ACCOUNT);
  if (Date.parse(createdAt) < VALID_FROM || cuts.length !== 1 || cuts[0].asset !== sent.asset) return null;

  const cut = cuts[0].amount;
  const bases = [
    { basis: "total", amount: sent.amount },
    { basis: "swap", amount: sent.amount - cut },
  ] as const;
  for (const { basis, amount } of bases) {
    const fee = amount > 0n && publishedFee(calculateCut(amount, cut, null).percent);
    if (fee) return { fee, basis, asOf: AS_OF };
  }
  return null;
}

function publishedFee(percent: bigint): PublishedFee | undefined {
  const fees = Object.keys(PUBLISHED_FEES) as PublishedFee[];
  return fees.find((fee) => {
    const difference = percent - PUBLISHED_FEES[fee];
    return difference <= TOLERANCE && difference >= -TOLERANCE;
  });
}
