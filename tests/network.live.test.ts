import { expect, test } from "vitest";
import { ASSET_CODES } from "../lib/assets.ts";
import { anchorQuote } from "../lib/anchor.ts";
import { fetchAccountTransactions } from "../lib/horizon.ts";
import { getQuote, type FullQuote } from "../lib/quote.ts";
import { decodePriceHistory, readOraclePrice, readPriceHistory, tickBefore } from "../lib/reflector.ts";

async function fullQuote(hash: string): Promise<FullQuote> {
  const quote = await getQuote(hash);
  if (quote.kind !== "full") throw new Error("Expected a full receipt");
  return quote;
}

const CASE_A = "c719a790f298d3e8a5a306b0845e42c0a2346a50ecd185efcf8fc68421fd2e4d";
const JUNE_2026_LEDGER = 63_200_000;

test("harga dari riwayat sama persis dengan price() di oracle", async () => {
  const latest = await (await fetch("https://horizon.stellar.org/ledgers?order=desc&limit=1")).json();
  const ledger = latest._embedded.records[0].sequence - 700;
  const history = await readPriceHistory(ledger);
  expect(history.size).toBeGreaterThanOrEqual(10);

  await Promise.all(
    [...history].flatMap(([tick, { prices }]) =>
      ASSET_CODES.map(async (asset) => expect(prices[asset], `${asset} ${tick}`).toBe(await readOraclePrice(asset, tick))),
    ),
  );
});

test("harga berumur berbulan-bulan masih terbaca", async () => {
  const admin = "GCJ2RDQLOVNOYBD2LELEGEVIDZ3LRLPHGANVOFJZXTUQHKHVZX2LMRFB";
  const history = decodePriceHistory(await fetchAccountTransactions(admin, JUNE_2026_LEDGER, 10));
  expect([...history.values()][0].prices.XLM).toBeGreaterThan(0n);
});

test("struk dari jaringan sama dengan data tes, dan harganya tersimpan di kontrak", async () => {
  const quote = await fullQuote(CASE_A);
  expect(quote).toMatchObject({ hash: CASE_A, costPercent: "0.5690", costUsd: "0.3181" });
  expect((await anchorQuote(quote)).state).toBe("stored");
});

test.runIf(process.env.TESTNET_PAYER_SECRET)("harga terbaru bisa ditulis ke kontrak, dan panggilan kedua tidak mengubahnya", async () => {
  const tick = tickBefore(Date.now() / 1000 - 600);
  const [sent, received] = await Promise.all([readOraclePrice("XLM", tick), readOraclePrice("EURC", tick)]);
  const quote = {
    ...(await fullQuote(CASE_A)),
    received: { asset: "EURC" as const, amount: "1.0000000" },
    price: { tick, source: "oracle" as const, proofTx: null, sent: String(sent), received: String(received) },
  };
  expect((await anchorQuote(quote)).state).toBe("stored");
  expect((await anchorQuote(quote)).state).toBe("stored");
});
