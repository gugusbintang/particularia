import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { getQuote } from "../lib/quote.ts";
import { decodePriceHistory, readOraclePrice, readPriceHistory } from "../lib/reflector.ts";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/f.json", import.meta.url), "utf8"));

vi.mock("../lib/horizon.ts", () => ({
  fetchTransaction: async () => fixture.transaction,
  fetchOperations: async () => fixture.operations,
}));
vi.mock("../lib/reflector.ts", async (original) => ({
  ...(await original<typeof import("../lib/reflector.ts")>()),
  readOraclePrice: vi.fn(),
  readPriceHistory: vi.fn(),
}));

test("struk potongan tanpa harga tidak disimpan di cache, sehingga dolarnya muncul kemudian", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.mocked(readOraclePrice).mockRejectedValue(new Error("down"));
  vi.mocked(readPriceHistory).mockRejectedValueOnce(new Error("down"));
  const { hash } = fixture.transaction;
  expect(await getQuote(hash)).toMatchObject({ cutPercent: "15.0000", cutUsd: null });

  vi.mocked(readPriceHistory).mockResolvedValue(decodePriceHistory(fixture.history));
  expect(await getQuote(hash)).toMatchObject({ cutPercent: "15.0000", cutUsd: "19.7586" });
  await getQuote(hash);
  expect(readPriceHistory).toHaveBeenCalledTimes(2);
});
