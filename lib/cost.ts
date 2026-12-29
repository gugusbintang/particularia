export type CostLabel = "wajar" | "agak_mahal" | "mahal";
export type Label = CostLabel | "di_ambang" | "sementara";

/** Prices of the sent and received assets at one point in time, on the same scale. */
export type PricePair = { sent: bigint; received: bigint };

export type Cost = {
  label: CostLabel;
  /** Fair value in the smallest unit of the received asset. */
  fairAmount: bigint;
  /** Percent with 4 decimals: 5690n means 0.5690%. */
  percent: bigint;
  /** Dollars with 4 decimals: 3181n means $0.3181. */
  usd: bigint;
};

const PRICE_SCALE = 10n ** 14n;
const AMOUNT_SCALE = 10n ** 7n;

export function calculateCost(sent: bigint, received: bigint, price: PricePair): Cost {
  const fairValue = sent * price.sent;
  const lostValue = fairValue - received * price.received;
  return {
    label: labelFor(lostValue, fairValue),
    fairAmount: divideRounded(fairValue, price.received),
    percent: divideRounded(lostValue * 1_000_000n, fairValue),
    usd: divideRounded(lostValue * 10_000n, PRICE_SCALE * AMOUNT_SCALE),
  };
}

/** Percent and dollars use 4 decimals. Dollars are null without a price for the sent asset. */
export function calculateCut(sent: bigint, cut: bigint, sentPrice: bigint | null) {
  return {
    percent: divideRounded(cut * 1_000_000n, sent),
    usd: sentPrice === null ? null : divideRounded(cut * sentPrice * 10_000n, PRICE_SCALE * AMOUNT_SCALE),
  };
}

/** Labels compare the exact values, not the rounded percentage. */
function labelFor(lostValue: bigint, fairValue: bigint): CostLabel {
  if (lostValue * 1000n < fairValue * 5n) return "wajar";
  if (lostValue * 100n <= fairValue * 2n) return "agak_mahal";
  return "mahal";
}

/** An empty `next` means the next price is not published yet. */
export function finalLabel(current: Cost, next: Cost | null): Label {
  if (!next) return "sementara";
  return current.label === next.label ? current.label : "di_ambang";
}

function divideRounded(value: bigint, divisor: bigint): bigint {
  const half = divisor / 2n;
  return (value < 0n ? value - half : value + half) / divisor;
}
