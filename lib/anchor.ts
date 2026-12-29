import { setTimeout as sleep } from "node:timers/promises";
import { Keypair, Networks, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import type { AssetCode } from "./assets.ts";
import { UPSTREAM_TIMEOUT_MS } from "./http.ts";
import type { FullQuote } from "./quote.ts";
import { buildCall, readContract, type PriceData } from "./soroban.ts";

const CONTRACT_ID = process.env.ANCHOR_CONTRACT_ID ?? "CDWUXLOGCECWVNMI4QHD4CUVXL5K4BGEWFCR4UDBMR4HG6F64UYX44KJ";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const FRIENDBOT_TIMEOUT_MS = 20_000;
const ANCHOR_TIMEOUT_MS = 50_000;
const MAX_ATTEMPTS = 4;
/** Transaksi yang diterima biasanya masuk dalam satu atau dua ledger. */
const POLL_ATTEMPTS = 10;
const LEDGER_MS = 5_000;

const testnet = {
  server: new rpc.Server(process.env.TESTNET_RPC_URL ?? "https://soroban-testnet.stellar.org", {
    timeout: UPSTREAM_TIMEOUT_MS,
  }),
  passphrase: Networks.TESTNET,
};

export type AnchorState = "stored" | "unavailable" | "mismatch";
export type Anchor = { state: AnchorState; contractId: string };

/** Menyimpan kedua harga acuan di kontrak testnet. Kegagalan di sini tidak boleh menggagalkan struk. */
export async function anchorQuote({ sent, received, price }: FullQuote): Promise<Anchor> {
  const references = [
    { asset: sent.asset, expected: BigInt(price.sent) },
    { asset: received.asset, expected: BigInt(price.received) },
  ];
  try {
    const stored = await withTimeout(Promise.all(references.map(({ asset }) => ensureAnchored(asset, price.tick))));
    return { state: compareAnchors(references.map((r) => r.expected), stored), contractId: CONTRACT_ID };
  } catch (error) {
    console.warn("Harga belum tersimpan di kontrak:", error);
    return { state: "unavailable", contractId: CONTRACT_ID };
  }
}

export function compareAnchors(expected: bigint[], stored: (bigint | null)[]): AnchorState {
  if (stored.includes(null)) return "unavailable";
  return expected.every((price, i) => price === stored[i]) ? "stored" : "mismatch";
}

async function ensureAnchored(asset: AssetCode, tick: number): Promise<bigint | null> {
  const existing = await readAnchor(asset, tick);
  if (existing !== null) return existing;

  return enqueue(async () => {
    const payer = await getPayer();
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const submitted = await submitAnchor(payer, asset, tick);
      const stored = await readAnchor(asset, tick);
      if (stored !== null) return stored;
      if (!submitted) await sleep(LEDGER_MS);
    }
    return null;
  });
}

let temporaryPayer: Promise<Keypair> | undefined;

/** Tanpa kunci di environment, tiap proses membuat satu akun testnet sementara yang hanya ada di memori. */
function getPayer(): Promise<Keypair> {
  const secret = process.env.TESTNET_PAYER_SECRET;
  if (secret) return Promise.resolve(Keypair.fromSecret(secret));

  temporaryPayer ??= createFundedPayer().catch((error: unknown) => {
    temporaryPayer = undefined;
    throw error;
  });
  return temporaryPayer;
}

async function createFundedPayer(): Promise<Keypair> {
  const payer = Keypair.random();
  const response = await fetch(`${FRIENDBOT_URL}?addr=${payer.publicKey()}`, { signal: AbortSignal.timeout(FRIENDBOT_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Friendbot menjawab ${response.status}`);
  return payer;
}

async function readAnchor(asset: AssetCode, tick: number): Promise<bigint | null> {
  const data = await readContract<PriceData | null>(testnet, CONTRACT_ID, "get", anchorArgs(asset, tick));
  return data?.price ?? null;
}

/**
 * Mengembalikan false jika transaksinya kalah cepat dari proses lain yang memakai akun pembayar yang sama.
 * Aman diulang, karena kontrak tidak menulis ulang harga yang sudah ada.
 */
async function submitAnchor(payer: Keypair, asset: AssetCode, tick: number): Promise<boolean> {
  const { server } = testnet;
  const account = await server.getAccount(payer.publicKey());
  const prepared = await server.prepareTransaction(buildCall(account, testnet, CONTRACT_ID, "anchor", anchorArgs(asset, tick)));
  prepared.sign(payer);
  const { hash, status } = await server.sendTransaction(prepared);
  if (status !== "PENDING") return false;
  const result = await server.pollTransaction(hash, { attempts: POLL_ATTEMPTS });
  return result.status === rpc.Api.GetTransactionStatus.SUCCESS;
}

function anchorArgs(asset: AssetCode, tick: number) {
  return [nativeToScVal(asset, { type: "symbol" }), nativeToScVal(tick, { type: "u64" })];
}

/** Satu akun pembayar hanya bisa mengirim satu transaksi pada satu waktu, jadi penulisan diantrekan. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Kontrak testnet terlalu lama menjawab")), ANCHOR_TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
