import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { EXAMPLES } from "../lib/examples.ts";
import { matchFee } from "../lib/fee-match.ts";
import type { AccountTransaction, Operation, Transaction } from "../lib/horizon.ts";
import { summarizeMovements, type CutMovements, type FullMovements } from "../lib/movements.ts";
import { buildCutQuote, buildQuote, chooseCutPrice, choosePrice } from "../lib/quote.ts";
import { decodePriceHistory, tickAfter, tickBefore } from "../lib/reflector.ts";

type Fixture = { transaction: Transaction; operations: Operation[]; history: AccountTransaction[] };

function load(name: string): Fixture {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

function fullMovements(operations: Operation[]): FullMovements {
  const movements = summarizeMovements(operations);
  if (movements.kind !== "full") throw new Error("Expected a full receipt");
  return movements;
}

function cutQuoteFor(name: string, withPrice = true) {
  const { transaction, operations, history } = load(name);
  const movements = summarizeMovements(operations) as CutMovements;
  expect(movements.kind).toBe("cut_only");
  const update = decodePriceHistory(history).get(tickBefore(Date.parse(transaction.created_at) / 1000));
  const isXlm = movements.sent.asset === "native";
  return buildCutQuote(transaction, movements, withPrice && isXlm ? chooseCutPrice(null, update, "XLM") : null);
}

function quoteFor(name: string) {
  const { transaction, operations, history } = load(name);
  const movements = fullMovements(operations);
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
  const movements = fullMovements(operations);
  const current = choosePrice(null, decodePriceHistory(history).get(1798515000), movements)!;
  expect(buildQuote(transaction, movements, current, null)).toMatchObject({
    status: "sementara",
    label: "sementara",
    range: ["0.5690"],
  });
});

test("harga oracle didahulukan dan tetap membawa hash bukti", () => {
  const movements = fullMovements(load("a").operations);
  const oracle = { sent: 1n, received: 2n };
  expect(choosePrice(oracle, { proofTx: "abc", prices: {} }, movements)).toEqual({ pair: oracle, source: "oracle", proofTx: "abc" });
  expect(choosePrice(null, undefined, movements)).toBeNull();
});

describe("struk potongan saja", () => {
  test("kasus f: 15% dari XLM, dengan nilai dolar dan bukti harga", () => {
    const quote = cutQuoteFor("f");
    expect(quote).toMatchObject({
      kind: "cut_only",
      status: "final",
      sent: { asset: "XLM", issuer: null, amount: "1176.4705882" },
      received: { asset: "TOKENIZATION", amount: "1000.0000000" },
      toOthers: [{ asset: "XLM", issuer: null, amount: "176.4705882" }],
      cutPercent: "15.0000",
      cutUsd: "19.7586",
      price: { tick: 1798521900, source: "riwayat" },
    });
    expect(quote.received.issuer).toMatch(/^GBPD/);
    expect(quote.toOthers[0].account).toMatch(/^GABP.*5XMP$/);
    expect(quote.price?.proofTx).toMatch(/^48b7b7bd/);
    for (const field of ["label", "fairAmount", "costPercent", "costUsd"]) expect(quote).not.toHaveProperty(field);
  });

  test("kasus f tetap menampilkan persen saat harga tidak tersedia", () => {
    expect(cutQuoteFor("f", false)).toMatchObject({ cutPercent: "15.0000", cutUsd: null, price: null });
  });

  test("kasus g: aset keluar tidak didukung, jadi tanpa dolar", () => {
    expect(cutQuoteFor("g")).toMatchObject({ sent: { asset: "yXLM" }, cutPercent: "0.5000", cutUsd: null, price: null });
  });

  test("contoh keempat di beranda sama dengan hasil hitung", () => {
    const { hash, cutPercent, cutUsd } = cutQuoteFor("f");
    expect(EXAMPLES[3]).toMatchObject({ hash, cutPercent, cutUsd });
  });
});

test.each([
  ["h", "DEX_ORDER"],
  ["j", "NO_SWAP"],
])("kasus %s ditolak dengan alasan %s", (name, reason) => {
  expect(() => summarizeMovements(load(name).operations)).toThrow(expect.objectContaining({ code: "UNSUPPORTED", reason }));
});

describe("asal potongan", () => {
  const matchOf = (name: string) => (name === "a" ? quoteFor(name) : cutQuoteFor(name)).cutMatch;

  test.each([
    ["a", "0.5", "total"],
    ["f", "15", "total"],
    ["g", "0.5", "total"],
    ["k", "15", "swap"],
    ["l", "0.6", "total"],
  ])("kasus %s cocok dengan tarif %s%% dari %s", (name, fee, basis) => {
    expect(matchOf(name)).toEqual({ fee, basis, asOf: "2026-07-24" });
  });

  test("persen potongan tetap dihitung dari total keluar", () => {
    expect(cutQuoteFor("k").cutPercent).toBe("13.0435");
    expect(cutQuoteFor("l").cutPercent).toBe("0.6001");
    expect(cutQuoteFor("l").toOthers).toHaveLength(2);
    expect(cutQuoteFor("m").cutPercent).toBe("16.2686");
  });

  // The 0.25% cut in case B goes to a different account, so it must stay neutral.
  test("kasus b, c, d, dan m tidak mendapat penjelasan", () => {
    expect(quoteFor("b").cutMatch).toBeNull();
    expect([quoteFor("c").cutMatch, quoteFor("d").cutMatch, matchOf("m")]).toEqual([null, null, null]);
  });

  const { transaction, operations } = load("f");
  const { sent, toOthers } = summarizeMovements(operations) as CutMovements;

  test("kasus n: 15% ke akun lain tidak dicocokkan", () => {
    expect(matchFee(transaction.created_at, sent, [{ ...toOthers[0], account: "LAIN" }])).toBeNull();
  });

  test("kasus o: tarif hanya berlaku sejak 25 Juli 2026 UTC", () => {
    expect(matchFee("2026-07-24T23:59:59Z", sent, toOthers)).toBeNull();
    expect(matchFee("2026-07-25T00:00:00Z", sent, toOthers)?.fee).toBe("15");
  });

  test("dua kiriman ke akun itu, atau aset yang berbeda, tidak dicocokkan", () => {
    expect(matchFee(transaction.created_at, sent, [...toOthers, ...toOthers])).toBeNull();
    expect(matchFee(transaction.created_at, sent, [{ ...toOthers[0], asset: "XLM:GPALSU" }])).toBeNull();
  });

  test("selisih sampai 0,01 poin persen masih cocok", () => {
    const feeFor = (amount: bigint) => matchFee(transaction.created_at, { asset: "native", amount: 1_000_000n }, [{ ...toOthers[0], amount }])?.fee;
    expect([feeFor(5_100n), feeFor(4_900n), feeFor(4_850n), feeFor(5_200n)]).toEqual(["0.5", "0.5", undefined, undefined]);
  });
});
