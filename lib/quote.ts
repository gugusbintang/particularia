import type { AssetCode } from "./assets.ts";
import { calculateCost, finalLabel, type Label, type PricePair } from "./cost.ts";
import { ReceiptError } from "./errors.ts";
import { formatAmount, formatFixed } from "./format.ts";
import { fetchOperations, fetchTransaction, type Transaction } from "./horizon.ts";
import { summarizeMovements, type Movements } from "./movements.ts";
import { readOraclePrice, readPriceHistory, tickAfter, tickBefore, type PriceUpdate } from "./reflector.ts";

/** Batas menunggu titik harga berikutnya sebelum dianggap memang tidak terbit. */
const NEXT_PRICE_GRACE_SECONDS = 600;
const MAX_CACHED_QUOTES = 500;

type Amount = { asset: AssetCode; amount: string };

export type Quote = {
  hash: string;
  createdAt: string;
  status: "final" | "sementara";
  label: Label;
  sent: Amount;
  received: Amount;
  recipient: string | null;
  toOthers: { asset: string; amount: string; account: string }[];
  fairAmount: string;
  costPercent: string;
  costUsd: string;
  range: string[];
  networkFee: string;
  price: { tick: number; source: PriceSource; proofTx: string | null; sent: string; received: string };
};

type PriceSource = "oracle" | "riwayat";
export type ResolvedPrice = { pair: PricePair; source: PriceSource; proofTx: string | null };

const cache = new Map<string, Promise<Quote>>();

/** Struk final selalu sama untuk hash yang sama, jadi cukup dihitung sekali per proses. */
export function getQuote(hash: string): Promise<Quote> {
  const cached = cache.get(hash);
  if (cached) return cached;

  const pending = createQuote(hash);
  cache.set(hash, pending);
  if (cache.size > MAX_CACHED_QUOTES) cache.delete(cache.keys().next().value!);
  pending.then(
    (quote) => quote.status === "sementara" && cache.delete(hash),
    () => cache.delete(hash),
  );
  return pending;
}

async function createQuote(hash: string): Promise<Quote> {
  const [transaction, operations] = await Promise.all([fetchTransaction(hash), fetchOperations(hash)]);
  if (!transaction.successful) {
    throw new ReceiptError("TX_FAILED", "Transaksi ini gagal di jaringan, jadi tidak ada penukaran yang terjadi.");
  }
  const movements = summarizeMovements(operations);
  const prices = await resolvePrices(transaction, movements);
  return buildQuote(transaction, movements, prices.current, prices.next);
}

export function buildQuote(
  transaction: Transaction,
  { sent, received, recipient, toOthers }: Movements,
  current: ResolvedPrice,
  next: ResolvedPrice | null,
): Quote {
  const cost = calculateCost(sent.amount, received.amount, current.pair);
  const nextCost = next && calculateCost(sent.amount, received.amount, next.pair);
  const percents = nextCost ? [cost.percent, nextCost.percent] : [cost.percent];
  return {
    hash: transaction.hash,
    createdAt: transaction.created_at,
    status: next ? "final" : "sementara",
    label: finalLabel(cost, nextCost),
    sent: { asset: sent.asset, amount: formatAmount(sent.amount) },
    received: { asset: received.asset, amount: formatAmount(received.amount) },
    recipient,
    toOthers: toOthers.map((transfer) => ({ ...transfer, amount: formatAmount(transfer.amount) })),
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

function transactionTick(transaction: Transaction): number {
  return tickBefore(Date.parse(transaction.created_at) / 1000);
}

async function resolvePrices(transaction: Transaction, movements: Movements) {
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
  if (!current) throw new ReceiptError("PRICE_NOT_FOUND", "Harga acuan untuk waktu transaksi ini belum terbit atau tidak tersedia.");
  if (!next && Date.now() / 1000 > nextTick + NEXT_PRICE_GRACE_SECONDS) {
    throw new ReceiptError("PRICE_NOT_FOUND", "Harga pembanding setelah transaksi ini tidak tersedia.");
  }
  return { current, next };
}

/** Oracle yang tidak menjawab bukan kegagalan, karena harga yang sama ada di riwayat ledger. */
async function readOraclePair({ sent, received }: Movements, tick: number): Promise<PricePair | null> {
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
  { sent, received }: Pick<Movements, "sent" | "received">,
): ResolvedPrice | null {
  const proofTx = update?.proofTx ?? null;
  if (oracle) return { pair: oracle, source: "oracle", proofTx };

  const sentPrice = update?.prices[sent.asset];
  const receivedPrice = update?.prices[received.asset];
  if (!sentPrice || !receivedPrice) return null;
  return { pair: { sent: sentPrice, received: receivedPrice }, source: "riwayat", proofTx };
}
