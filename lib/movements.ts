import { assetName, supportedAsset, type AssetCode } from "./assets.ts";
import { ReceiptError } from "./errors.ts";
import { parseAmount } from "./format.ts";
import type { Operation, PaymentOperation } from "./horizon.ts";

export type Transfer = { asset: string; amount: bigint; account: string };

export type Movements = {
  sent: { asset: AssetCode; amount: bigint };
  received: { asset: AssetCode; amount: bigint };
  /** Akun penerima jika hasil penukaran tidak kembali ke pengirim. */
  recipient: string | null;
  toOthers: Transfer[];
};

type Leg = { from: string; to: string; paid: Omit<Transfer, "account">; got: Omit<Transfer, "account">; isPath: boolean };

/** Merangkum satu transaksi menjadi satu aset keluar dan satu aset diterima dari sudut pandang pengirim. */
export function summarizeMovements(operations: Operation[]): Movements {
  const legs = operations.filter(isPayment).map(toLeg);
  const sender = legs.find((leg) => leg.isPath)?.from;
  if (!sender) throw unsupported("Transaksi ini tidak berisi penukaran aset.");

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
    throw unsupported("Struk hanya bisa dibuat jika ada tepat satu aset keluar dan satu aset diterima.");
  }
  const [[sentId, sentAmount]] = outgoing;
  const [[receivedId, receivedAmount]] = incoming;
  if (sentId === receivedId) throw unsupported("Aset yang keluar dan diterima sama, jadi tidak ada kurs yang bisa dinilai.");

  return {
    sent: { asset: requireSupported(sentId), amount: -sentAmount },
    received: { asset: requireSupported(receivedId), amount: receivedAmount },
    recipient: delivery?.to ?? null,
    toOthers: outbound
      .filter((leg) => leg !== delivery)
      .map((leg) => ({ asset: assetName(leg.paid.asset), amount: leg.paid.amount, account: leg.to })),
  };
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

function requireSupported(id: string): AssetCode {
  const asset = supportedAsset(id);
  if (!asset) throw unsupported(`${assetName(id)} dari penerbit ini belum didukung. Aset yang didukung: XLM, USDC, dan EURC.`);
  return asset;
}

function unsupported(reason: string) {
  return new ReceiptError("UNSUPPORTED", reason);
}
