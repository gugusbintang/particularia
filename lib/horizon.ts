import { ReceiptError } from "./errors.ts";
import { UPSTREAM_TIMEOUT_MS, upstreamDown } from "./http.ts";

const HORIZON_URL = process.env.HORIZON_URL ?? "https://horizon.stellar.org";

export type Operation = { type: string };

export type PaymentOperation = Operation & {
  from: string;
  to: string;
  amount: string;
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  source_amount?: string;
  source_asset_type?: string;
  source_asset_code?: string;
  source_asset_issuer?: string;
};

export type Transaction = {
  hash: string;
  ledger: number;
  created_at: string;
  successful: boolean;
  fee_charged: string;
};

export type AccountTransaction = { hash: string; envelope_xdr: string; successful: boolean };

type Page<T> = { _embedded: { records: T[] } };

export function fetchTransaction(hash: string): Promise<Transaction> {
  return getJson(`/transactions/${hash}`);
}

/** Satu transaksi Stellar berisi paling banyak 100 operasi, jadi satu halaman selalu cukup. */
export async function fetchOperations(hash: string): Promise<Operation[]> {
  return (await getJson<Page<Operation>>(`/transactions/${hash}/operations?limit=200`))._embedded.records;
}

export async function fetchAccountTransactions(account: string, fromLedger: number, limit: number) {
  const cursor = BigInt(fromLedger) << 32n;
  const path = `/accounts/${account}/transactions?cursor=${cursor}&order=asc&limit=${limit}`;
  return (await getJson<Page<AccountTransaction>>(path))._embedded.records;
}

async function getJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(HORIZON_URL + path, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch (error) {
    throw upstreamDown(error);
  }
  if (response.status === 404) {
    throw new ReceiptError("TX_NOT_FOUND", "Transaksi tidak ada di mainnet. Cek lagi hash-nya.");
  }
  if (!response.ok) throw upstreamDown(`${response.status} ${path}`);
  return response.json();
}
