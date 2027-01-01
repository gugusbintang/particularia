import { beforeEach, expect, test, vi } from "vitest";
import * as anchorRoute from "../app/api/anchor/route.ts";
import * as receiptRoute from "../app/api/receipt/route.ts";
import { anchorQuote } from "../lib/anchor.ts";
import { ReceiptError } from "../lib/errors.ts";
import { getQuote, type Quote } from "../lib/quote.ts";

vi.mock("../lib/quote.ts", () => ({ getQuote: vi.fn() }));
vi.mock("../lib/anchor.ts", async (original) => ({
  ...(await original<typeof import("../lib/anchor.ts")>()),
  anchorQuote: vi.fn(async () => ({ state: "stored", contractId: "C" })),
}));

const HASH = "ab".repeat(32);
const quote = { kind: "full", hash: HASH, price: { tick: 300, sent: "1", received: "2" } } as Quote;
const cutQuote = { kind: "cut_only", hash: HASH } as Quote;

let client = 0;
const request = (body: unknown, ip = `10.0.0.${++client}`) =>
  new Request("http://localhost/api", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) });

beforeEach(() => {
  vi.mocked(getQuote).mockReset().mockResolvedValue(quote);
  vi.mocked(anchorQuote).mockClear();
});

test("struk langsung dikirim tanpa menunggu kontrak", async () => {
  const body = await (await receiptRoute.POST(request({ hash: HASH }))).json();
  expect(body).toMatchObject({ kind: "full", anchor: { state: "pending", contractId: expect.stringMatching(/^C/) } });
  vi.mocked(getQuote).mockResolvedValue(cutQuote);
  expect((await (await receiptRoute.POST(request({ hash: HASH }))).json()).anchor).toBeNull();
  expect(anchorQuote).not.toHaveBeenCalled();
});

test("/api/anchor mengabaikan harga dan waktu dari pemanggil", async () => {
  const response = await anchorRoute.POST(request({ hash: HASH, price: { tick: 600, sent: "9", received: "9" }, tick: 600 }));
  expect(await response.json()).toEqual({ state: "stored", contractId: "C" });
  expect(getQuote).toHaveBeenCalledWith(HASH);
  expect(anchorQuote).toHaveBeenCalledWith(quote);
});

test("struk potongan saja tidak disimpan ke kontrak", async () => {
  vi.mocked(getQuote).mockResolvedValue(cutQuote);
  expect(await (await anchorRoute.POST(request({ hash: HASH }))).json()).toBeNull();
  expect(anchorQuote).not.toHaveBeenCalled();
});

test("batas permintaan kedua rute dihitung terpisah", async () => {
  const ip = "10.1.1.1";
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await receiptRoute.POST(request({ hash: HASH }, ip))).status);
  expect(statuses).toEqual([...Array(10).fill(200), 429]);
  expect((await anchorRoute.POST(request({ hash: HASH }, ip))).status).toBe(200);
});

test("situs lain boleh membaca struk, termasuk galatnya, tetapi tidak /api/anchor", async () => {
  const origin = (response: Response) => response.headers.get("access-control-allow-origin");
  expect(origin(await receiptRoute.POST(request({ hash: HASH })))).toBe("*");
  vi.mocked(getQuote).mockRejectedValue(new ReceiptError("TX_NOT_FOUND", "TX_NOT_FOUND"));
  const notFound = await receiptRoute.POST(request({ hash: HASH }));
  expect([notFound.status, origin(notFound)]).toEqual([404, "*"]);
  const invalid = await receiptRoute.POST(request({ hash: "halo" }));
  expect([invalid.status, origin(invalid)]).toEqual([400, "*"]);

  const preflight = receiptRoute.OPTIONS();
  expect(preflight.headers.get("access-control-allow-methods")).toBe("POST");
  expect(preflight.headers.get("access-control-allow-headers")).toBe("content-type");
  expect(origin(await anchorRoute.POST(request({ hash: HASH })))).toBeNull();
  expect(anchorRoute).not.toHaveProperty("OPTIONS");
});
