import { isSupported, supportedAsset, toAssetRef, type AssetCode, type AssetRef } from "./assets.ts";
import { calculateCost, calculateCut, finalLabel, type Label, type PricePair } from "./cost.ts";
import { ReceiptError } from "./errors.ts";
import { matchFee, type CutMatch } from "./fee-match.ts";
import { formatAmount, formatFixed } from "./format.ts";
import { fetchOperations, fetchTransaction, type Transaction } from "./horizon.ts";
import { summarizeMovements, type CutMovements, type FullMovements } from "./movements.ts";
import { readOraclePrice, readPriceHistory, tickAfter, tickBefore, type PriceUpdate } from "./reflector.ts";

/** How long to wait for the next price before treating it as never published. */
const NEXT_PRICE_GRACE_SECONDS = 600;
const MAX_CACHED_QUOTES = 500;

type Amount = { asset: AssetCode; amount: string };

export type FullQuote = {
  kind: "full";
  hash: string;
  createdAt: string;
  status: "final" | "sementara";
  label: Label;
  sent: Amount;
  received: Amount;
  recipient: string | null;
  toOthers: { asset: string; amount: string; account: string }[];
  cutMatch: CutMatch | null;
  fairAmount: string;
  costPercent: string;
  costUsd: string;
  range: string[];
  networkFee: string;
  price: { tick: number; source: PriceSource; proofTx: string | null; sent: string; received: string };
};

type AssetAmount = AssetRef & { amount: string };

/** Shows only what was sent to other accounts. It has no label or total cost, because the rate is unknown. */
export type CutQuote = {
  kind: "cut_only";
  hash: string;
  createdAt: string;
  status: "final";
  sent: AssetAmount;
  received: AssetAmount;
  toOthers: (AssetAmount & { account: string })[];
  cutMatch: CutMatch | null;
  cutPercent: string;
  cutUsd: string | null;
  networkFee: string;
  price: { tick: number; source: PriceSource; proofTx: string | null } | null;
};

export type Quote = FullQuote | CutQuote;

type PriceSource = "oracle" | "riwayat";
export type CutPrice = { value: bigint; source: PriceSource; proofTx: string | null };
export type ResolvedPrice = { pair: PricePair; source: PriceSource; proofTx: string | null };

const cache = new Map<string, Promise<Quote>>();

/** A final receipt never changes for the same hash, so each process calculates it once. */
export function getQuote(hash: string): Promise<Quote> {
  const cached = cache.get(hash);
  if (cached) return cached;

  const pending = createQuote(hash);
  cache.set(hash, pending);
  if (cache.size > MAX_CACHED_QUOTES) cache.delete(cache.keys().next().value!);
  pending.then(
    (quote) => isComplete(quote) || cache.delete(hash),
    () => cache.delete(hash),
  );
  return pending;
}

/** Incomplete receipts are not cached, so a price published later can still show up. */
function isComplete(quote: Quote): boolean {
  if (quote.kind === "full") return quote.status === "final";
  return quote.price !== null || !isSupported(quote.sent);
}

async function createQuote(hash: string): Promise<Quote> {
  const [transaction, operations] = await Promise.all([fetchTransaction(hash), fetchOperations(hash)]);
  if (!transaction.successful) {
    throw new ReceiptError("TX_FAILED", "TX_FAILED");
  }
  const movements = summarizeMovements(operations);
  if (movements.kind === "cut_only") {
    return buildCutQuote(transaction, movements, await resolveCutPrice(transaction, movements.sent.asset));
  }
  const prices = await resolvePrices(transaction, movements);
  return buildQuote(transaction, movements, prices.current, prices.next);
}

export function buildQuote(
  transaction: Transaction,
  { sent, received, recipient, toOthers }: FullMovements,
  current: ResolvedPrice,
  next: ResolvedPrice | null,
): FullQuote {
  const cost = calculateCost(sent.amount, received.amount, current.pair);
  const nextCost = next && calculateCost(sent.amount, received.amount, next.pair);
  const percents = nextCost ? [cost.percent, nextCost.percent] : [cost.percent];
  return {
    kind: "full",
    hash: transaction.hash,
    createdAt: transaction.created_at,
    status: next ? "final" : "sementara",
    label: finalLabel(cost, nextCost),
    sent: { asset: sent.asset, amount: formatAmount(sent.amount) },
    received: { asset: received.asset, amount: formatAmount(received.amount) },
    recipient,
    toOthers: toOthers.map(({ asset, amount, account }) => ({
      asset: toAssetRef(asset).asset,
      amount: formatAmount(amount),
      account,
    })),
    cutMatch: matchFee(transaction.created_at, { asset: sent.id, amount: sent.amount }, toOthers),
    fairAmount: formatAmount(cost.fairAmount),
    costPercent: formatFixed(cost.percent, 4),
    costUsd: formatFixed(cost.usd, 4),
    range: percents.sort((a, b) => (a < b ? -1 : 1)).map((percent) => formatFixed(percent, 4)),
    networkFee: formatAmount(BigInt(transaction.fee_charged)),
    price: {
      tick: transactionTick(transaction),
      source: current.source,
      proofTx: current.proofTx,
      sent: current.pair.sent.toString(),
      received: current.pair.received.toString(),
    },
  };
}

export function buildCutQuote(transaction: Transaction, movements: CutMovements, price: CutPrice | null): CutQuote {
  const { sent, received, toOthers, cut } = movements;
  const { percent, usd } = calculateCut(sent.amount, cut, price?.value ?? null);
  return {
    kind: "cut_only",
    hash: transaction.hash,
    createdAt: transaction.created_at,
    status: "final",
    sent: toAssetAmount(sent),
    received: toAssetAmount(received),
    toOthers: toOthers.map((transfer) => ({ ...toAssetAmount(transfer), account: transfer.account })),
    cutMatch: matchFee(transaction.created_at, sent, toOthers),
    cutPercent: formatFixed(percent, 4),
    cutUsd: usd === null ? null : formatFixed(usd, 4),
    networkFee: formatAmount(BigInt(transaction.fee_charged)),
    price: price && { tick: transactionTick(transaction), source: price.source, proofTx: price.proofTx },
  };
}

function toAssetAmount({ asset, amount }: { asset: string; amount: bigint }): AssetAmount {
  return { ...toAssetRef(asset), amount: formatAmount(amount) };
}

function transactionTick(transaction: Transaction): number {
  return tickBefore(Date.parse(transaction.created_at) / 1000);
}

async function resolvePrices(transaction: Transaction, movements: FullMovements) {
  const tick = transactionTick(transaction);
  const nextTick = tickAfter(tick);
  const [history, currentOracle, nextOracle] = await Promise.all([
    readPriceHistory(transaction.ledger).catch((error: unknown) => ({ error })),
    readOraclePair(movements, tick),
    readOraclePair(movements, nextTick),
  ]);
  const updates = history instanceof Map ? history : new Map<number, PriceUpdate>();
  const current = choosePrice(currentOracle, updates.get(tick), movements);
  const next = choosePrice(nextOracle, updates.get(nextTick), movements);

  if ((!current || !next) && "error" in history) throw history.error;
  if (!current) throw new ReceiptError("PRICE_NOT_FOUND", "NO_PRICE");
  if (!next && Date.now() / 1000 > nextTick + NEXT_PRICE_GRACE_SECONDS) {
    throw new ReceiptError("PRICE_NOT_FOUND", "NO_NEXT_PRICE");
  }
  return { current, next };
}

/** The percentage needs no price, so a missing price only hides the dollar value. */
async function resolveCutPrice(transaction: Transaction, sentId: string): Promise<CutPrice | null> {
  const asset = supportedAsset(sentId);
  if (!asset) return null;

  const tick = transactionTick(transaction);
  const [oracle, history] = await Promise.allSettled([readOraclePrice(asset, tick), readPriceHistory(transaction.ledger)]);
  for (const result of [oracle, history]) {
    if (result.status === "rejected") console.warn("Price source unavailable:", result.reason);
  }
  const update = history.status === "fulfilled" ? history.value.get(tick) : undefined;
  return chooseCutPrice(oracle.status === "fulfilled" ? oracle.value : null, update, asset);
}

export function chooseCutPrice(oracle: bigint | null, update: PriceUpdate | undefined, asset: AssetCode): CutPrice | null {
  const proofTx = update?.proofTx ?? null;
  if (oracle) return { value: oracle, source: "oracle", proofTx };
  const value = update?.prices[asset];
  return value ? { value, source: "riwayat", proofTx } : null;
}

/** A silent oracle is not a failure, because the ledger history has the same price. */
async function readOraclePair({ sent, received }: FullMovements, tick: number): Promise<PricePair | null> {
  try {
    const [sentPrice, receivedPrice] = await Promise.all([
      readOraclePrice(sent.asset, tick),
      readOraclePrice(received.asset, tick),
    ]);
    return sentPrice && receivedPrice ? { sent: sentPrice, received: receivedPrice } : null;
  } catch (error) {
    console.warn("Oracle mainnet tidak terbaca, memakai riwayat:", error);
    return null;
  }
}

export function choosePrice(
  oracle: PricePair | null,
  update: PriceUpdate | undefined,
  { sent, received }: Pick<FullMovements, "sent" | "received">,
): ResolvedPrice | null {
  const proofTx = update?.proofTx ?? null;
  if (oracle) return { pair: oracle, source: "oracle", proofTx };

  const sentPrice = update?.prices[sent.asset];
  const receivedPrice = update?.prices[received.asset];
  if (!sentPrice || !receivedPrice) return null;
  return { pair: { sent: sentPrice, received: receivedPrice }, source: "riwayat", proofTx };
}
