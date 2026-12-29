import { supportedAsset, toAssetRef, type AssetCode } from "./assets.ts";
import { ReceiptError, type ErrorReason } from "./errors.ts";
import { parseAmount } from "./format.ts";
import type { Operation, PaymentOperation } from "./horizon.ts";

export type Transfer = { asset: string; amount: bigint; account: string };

export type FullMovements = {
  kind: "full";
  sent: { asset: AssetCode; amount: bigint };
  received: { asset: AssetCode; amount: bigint };
  /** The receiving account, if the swapped asset does not come back to the sender. */
  recipient: string | null;
  toOthers: Transfer[];
};

/** A swap where at least one asset has no reference price. Assets are full ids, not codes. */
export type CutMovements = {
  kind: "cut_only";
  sent: { asset: string; amount: bigint };
  received: { asset: string; amount: bigint };
  toOthers: Transfer[];
  /** Total sent to other accounts, in the sent asset. */
  cut: bigint;
};

export type Movements = FullMovements | CutMovements;

type Leg = { from: string; to: string; paid: Omit<Transfer, "account">; got: Omit<Transfer, "account">; isPath: boolean };

/** Sums up a transaction as one asset sent and one asset received, as seen by the sender. */
export function summarizeMovements(operations: Operation[]): Movements {
  const legs = operations.filter(isPayment).map(toLeg);
  const sender = legs.find((leg) => leg.isPath)?.from;
  if (!sender) throw unsupported(reasonWithoutSwap(operations));

  const balance = new Map<string, bigint>();
  const change = (asset: string, amount: bigint) => balance.set(asset, (balance.get(asset) ?? 0n) + amount);
  for (const leg of legs) {
    if (leg.from === sender) change(leg.paid.asset, -leg.paid.amount);
    if (leg.to === sender) change(leg.got.asset, leg.got.amount);
  }

  const outgoing = [...balance].filter(([, amount]) => amount < 0n);
  const incoming = [...balance].filter(([, amount]) => amount > 0n);
  const outbound = legs.filter((leg) => leg.from === sender && leg.to !== sender);

  const delivery = incoming.length === 0 ? largestPathPayment(outbound) : undefined;
  if (delivery) incoming.push([delivery.got.asset, delivery.got.amount]);

  if (outgoing.length !== 1 || incoming.length !== 1) {
    throw unsupported("NOT_ONE_TO_ONE");
  }
  const [[sentId, sentAmount]] = outgoing;
  const [[receivedId, receivedAmount]] = incoming;
  if (sentId === receivedId) throw unsupported("SAME_ASSET");

  const toOthers = outbound
    .filter((leg) => leg !== delivery)
    .map((leg) => ({ asset: leg.paid.asset, amount: leg.paid.amount, account: leg.to }));
  const sent = { asset: sentId, amount: -sentAmount };
  const received = { asset: receivedId, amount: receivedAmount };

  const sentCode = supportedAsset(sentId);
  const receivedCode = supportedAsset(receivedId);
  if (!sentCode || !receivedCode) {
    if (delivery) throw unsupported("UNKNOWN_ASSET");
    return { kind: "cut_only", sent, received, toOthers, cut: totalCut(sent, toOthers) };
  }
  return {
    kind: "full",
    sent: { ...sent, asset: sentCode },
    received: { ...received, asset: receivedCode },
    recipient: delivery?.to ?? null,
    toOthers: toOthers.map((transfer) => ({ ...transfer, asset: toAssetRef(transfer.asset).asset })),
  };
}

/**
 * The cut is a share of the sent asset, so it only makes sense when every transfer uses that asset.
 * Without a cut there is nothing to show: a "0%" receipt would look free although the rate is unknown.
 */
function totalCut(sent: { asset: string; amount: bigint }, toOthers: Transfer[]): bigint {
  const cut = toOthers.reduce((sum, transfer) => sum + transfer.amount, 0n);
  const isShareOfSent = toOthers.every((transfer) => transfer.asset === sent.asset) && cut <= sent.amount;
  if (cut === 0n || !isShareOfSent) throw unsupported("UNKNOWN_ASSET");
  return cut;
}

const ORDER_TYPES = ["manage_sell_offer", "manage_buy_offer", "create_passive_sell_offer"];

function reasonWithoutSwap(operations: Operation[]): ErrorReason {
  if (operations.some(({ type }) => type === "invoke_host_function")) return "CONTRACT_CALL";
  if (operations.some(({ type }) => ORDER_TYPES.includes(type))) return "DEX_ORDER";
  return "NO_SWAP";
}

const PAYMENT_TYPES = ["payment", "path_payment_strict_send", "path_payment_strict_receive"];

function isPayment(operation: Operation): operation is PaymentOperation {
  return PAYMENT_TYPES.includes(operation.type);
}

function toLeg(op: PaymentOperation): Leg {
  const isPath = op.type !== "payment";
  const got = { asset: assetId(op.asset_type, op.asset_code, op.asset_issuer), amount: parseAmount(op.amount) };
  const paid = isPath
    ? {
        asset: assetId(op.source_asset_type, op.source_asset_code, op.source_asset_issuer),
        amount: parseAmount(op.source_amount!),
      }
    : got;
  return { from: op.from, to: op.to, paid, got, isPath };
}

function assetId(type?: string, code?: string, issuer?: string): string {
  return type === "native" ? "native" : `${code}:${issuer}`;
}

function largestPathPayment(legs: Leg[]): Leg | undefined {
  return legs
    .filter((leg) => leg.isPath)
    .reduce<Leg | undefined>((max, leg) => (max && max.paid.amount >= leg.paid.amount ? max : leg), undefined);
}

function unsupported(reason: ErrorReason) {
  return new ReceiptError("UNSUPPORTED", reason);
}
