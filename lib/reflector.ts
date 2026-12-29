import { Address, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { AssetCode } from "./assets.ts";
import { fetchAccountTransactions, type AccountTransaction } from "./horizon.ts";
import { UPSTREAM_TIMEOUT_MS } from "./http.ts";
import { readContract, type PriceData } from "./soroban.ts";

const REFLECTOR = "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN";
const REFLECTOR_ADMIN = "GCJ2RDQLOVNOYBD2LELEGEVIDZ3LRLPHGANVOFJZXTUQHKHVZX2LMRFB";
const TICK_SECONDS = 300;
const LEDGERS_BEFORE = 90;
const HISTORY_LIMIT = 10;

/** Position of each asset in the assets() list of the Reflector mainnet contract. */
const ASSET_INDEX: Record<AssetCode, number> = { USDC: 5, XLM: 13, EURC: 15 };

const mainnet = {
  server: new rpc.Server(process.env.MAINNET_RPC_URL ?? "https://mainnet.sorobanrpc.com", {
    timeout: UPSTREAM_TIMEOUT_MS,
  }),
  passphrase: Networks.PUBLIC,
};

export type PriceUpdate = { proofTx: string; prices: Partial<Record<AssetCode, bigint>> };

export function tickBefore(unixSeconds: number): number {
  return Math.floor(unixSeconds / TICK_SECONDS) * TICK_SECONDS;
}

export function tickAfter(tick: number): number {
  return tick + TICK_SECONDS;
}

/** The price still held by the oracle, or null if it was removed or is not published yet. */
export async function readOraclePrice(asset: AssetCode, tick: number): Promise<bigint | null> {
  const assetArg = xdr.ScVal.scvVec([nativeToScVal("Other", { type: "symbol" }), nativeToScVal(asset, { type: "symbol" })]);
  const data = await readContract<PriceData | null>(mainnet, REFLECTOR, "price", [
    assetArg,
    nativeToScVal(tick, { type: "u64" }),
  ]);
  return data && Number(data.timestamp) === tick ? data.price : null;
}

/** Prices from the set_price transactions around the user's ledger, grouped by time. */
export async function readPriceHistory(ledger: number): Promise<Map<number, PriceUpdate>> {
  return decodePriceHistory(await fetchAccountTransactions(REFLECTOR_ADMIN, ledger - LEDGERS_BEFORE, HISTORY_LIMIT));
}

export function decodePriceHistory(transactions: AccountTransaction[]): Map<number, PriceUpdate> {
  const updates = new Map<number, PriceUpdate>();
  for (const { hash, envelope_xdr, successful } of transactions) {
    const call = successful && decodeSetPrice(envelope_xdr);
    if (call) updates.set(call.tick, { proofTx: hash, prices: call.prices });
  }
  return updates;
}

function decodeSetPrice(envelopeXdr: string) {
  const envelope = TransactionBuilder.fromXDR(envelopeXdr, Networks.PUBLIC);
  const [operation] = "innerTransaction" in envelope ? envelope.innerTransaction.operations : envelope.operations;
  if (operation?.type !== "invokeHostFunction" || operation.func.type !== "hostFunctionTypeInvokeContract") return null;

  const { contractAddress, functionName, args } = operation.func.invokeContract;
  if (Address.fromScAddress(contractAddress).toString() !== REFLECTOR || functionName.toString() !== "set_price") return null;

  const { mask, prices } = scValToNative(args[0]) as { mask: Uint8Array; prices: bigint[] };
  const milliseconds = scValToNative(args[1]) as bigint;
  return { tick: Number(milliseconds / 1000n), prices: unpackPrices(mask, prices) };
}

/** `prices` holds only the assets whose bit is set in `mask`, starting from the lowest bit. */
export function unpackPrices(mask: Uint8Array, prices: bigint[]): Partial<Record<AssetCode, bigint>> {
  const hasPrice = (index: number) => ((mask[index >> 3] >> (index & 7)) & 1) === 1;
  const unpacked: Partial<Record<AssetCode, bigint>> = {};
  for (const [asset, index] of Object.entries(ASSET_INDEX) as [AssetCode, number][]) {
    if (!hasPrice(index)) continue;
    const position = Array.from({ length: index }, (_, i) => i).filter(hasPrice).length;
    unpacked[asset] = prices[position];
  }
  return unpacked;
}
