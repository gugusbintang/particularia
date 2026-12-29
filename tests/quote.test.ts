import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { EXAMPLES } from "../lib/examples.ts";
import type { AccountTransaction, Operation, Transaction } from "../lib/horizon.ts";
import { summarizeMovements } from "../lib/movements.ts";
import { buildQuote, choosePrice } from "../lib/quote.ts";
import { decodePriceHistory, tickAfter, tickBefore } from "../lib/reflector.ts";

type Fixture = { transaction: Transaction; operations: Operation[]; history: AccountTransaction[] };

function load(name: string): Fixture {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

function quoteFor(name: string) {
  const { transaction, operations, history } = load(name);
  const movements = summarizeMovements(operations);
  const updates = decodePriceHistory(history);
  const tick = tickBefore(Date.parse(transaction.created_at) / 1000);
  const current = choosePrice(null, updates.get(tick), movements)!;
  return buildQuote(transaction, movements, current, choosePrice(null, updates.get(tickAfter(tick)), movements));
}

describe("transaksi asli dari PRD", () => {
  test.each([
    ["a", "agak_mahal", "0.5690", "0.3181", "0.5656"],
    ["b", "wajar", "0.3877", "0.0251", "0.2924"],
    ["c", "wajar", "0.3349", "0.4578", "0.3144"],
    ["d", "wajar", "0.1361", "0.0068", "0.0379"],
  ])("kasus %s", (name, label, costPercent, costUsd, nextPercent) => {
    const quote = quoteFor(name);
    expect(quote).toMatchObject({ label, costPercent, costUsd, status: "final" });
    expect(quote.range).toEqual([nextPercent, costPercent]);
  });

  test("kasus a merinci potongan dan bukti harga", () => {
    const quote = quoteFor("a");
    expect(quote).toMatchObject({
      sent: { asset: "XLM", amount: "500.0000000" },
      received: { asset: "USDC", amount: "55.5913236" },
      fairAmount: "55.9094576",
      recipient: null,
      price: { tick: 1798515000, source: "riwayat" },
    });
    expect(quote.toOthers).toMatchObject([{ asset: "XLM", amount: "2.5000000" }]);
    expect(quote.price.proofTx).toMatch(/^8602350d54/);
  });

  test("kasus d mengenali penerima, bukan menghitungnya sebagai potongan", () => {
    const quote = quoteFor("d");
    expect(quote.recipient).toMatch(/^GAFPB/);
    expect(quote.toOthers).toEqual([]);
  });

  test("kasus e ditolak karena asetnya tidak didukung", () => {
    expect(() => quoteFor("e")).toThrow(expect.objectContaining({ code: "UNSUPPORTED" }));
  });

  test("contoh di beranda sama dengan hasil hitung", () => {
    for (const [i, name] of ["a", "c", "d"].entries()) {
      const { hash, label, costUsd, sent, received } = quoteFor(name);
      expect(EXAMPLES[i]).toMatchObject({ hash, label, costUsd });
      expect(EXAMPLES[i].sent.asset).toBe(sent.asset);
      expect(Number(EXAMPLES[i].sent.amount)).toBeCloseTo(Number(sent.amount), 1);
      expect(EXAMPLES[i].received.asset).toBe(received.asset);
      expect(Number(EXAMPLES[i].received.amount)).toBeCloseTo(Number(received.amount), 1);
    }
  });
});

test("tanpa harga berikutnya, struk berstatus sementara", () => {
  const { transaction, operations, history } = load("a");
  const movements = summarizeMovements(operations);
  const current = choosePrice(null, decodePriceHistory(history).get(1798515000), movements)!;
  expect(buildQuote(transaction, movements, current, null)).toMatchObject({
    status: "sementara",
    label: "sementara",
    range: ["0.5690"],
  });
});

test("harga oracle didahulukan dan tetap membawa hash bukti", () => {
  const movements = summarizeMovements(load("a").operations);
  const oracle = { sent: 1n, received: 2n };
  expect(choosePrice(oracle, { proofTx: "abc", prices: {} }, movements)).toEqual({ pair: oracle, source: "oracle", proofTx: "abc" });
  expect(choosePrice(null, undefined, movements)).toBeNull();
});
