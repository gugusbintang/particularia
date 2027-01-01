import { describe, expect, test } from "vitest";
import { isSupported, toAssetRef } from "../lib/assets.ts";
import { compareAnchors } from "../lib/anchor.ts";
import { calculateCost, finalLabel } from "../lib/cost.ts";
import { displayCutPercent, displayCutUsd, displayUsd, formatFixed, parseAmount } from "../lib/format.ts";
import { extractHash, parseHash } from "../lib/hash.ts";
import { langFrom } from "../lib/i18n.ts";
import { summarizeMovements } from "../lib/movements.ts";
import { isRateLimited } from "../lib/rate-limit.ts";
import { unpackPrices } from "../lib/reflector.ts";

const USDC = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const PAR = { sent: 10n ** 14n, received: 10n ** 14n };
const costOf = (received: bigint) => calculateCost(1_000_000n, received, PAR);

const swap = (overrides = {}) => ({
  type: "path_payment_strict_send",
  from: "SENDER",
  to: "SENDER",
  source_amount: "10.0000000",
  source_asset_type: "native",
  amount: "1.0000000",
  asset_type: "credit_alphanum4",
  asset_code: "USDC",
  asset_issuer: USDC,
  ...overrides,
});

describe("label", () => {
  test.each([
    [1_010_000n, "wajar"],
    [995_001n, "wajar"],
    [995_000n, "agak_mahal"],
    [980_000n, "agak_mahal"],
    [979_999n, "mahal"],
  ])("menerima %s dari 1.000.000 berarti %s", (received, label) => {
    expect(costOf(received).label).toBe(label);
  });

  test("hasil negatif tetap ditulis negatif", () => {
    expect(formatFixed(costOf(1_010_000n).percent, 4)).toBe("-1.0000");
    expect(displayUsd("id", "-0.0100")).toBe("-$0,01");
    expect(displayUsd("en", "-0.0100")).toBe("-$0.01");
  });

  test("dua titik harga yang berbeda label menjadi di ambang", () => {
    expect(finalLabel(costOf(995_001n), costOf(994_000n))).toBe("di_ambang");
    expect(finalLabel(costOf(999_000n), costOf(998_000n))).toBe("wajar");
  });
});

describe("pergerakan aset", () => {
  test("USDC dari penerbit lain ditolak", () => {
    expect(() => summarizeMovements([swap({ asset_issuer: "GPALSU" })])).toThrow(expect.objectContaining({ code: "UNSUPPORTED" }));
  });

  test("transaksi tanpa path payment ditolak", () => {
    expect(() => summarizeMovements([swap({ type: "payment" })])).toThrow("NO_SWAP");
    expect(() => summarizeMovements([])).toThrow("NO_SWAP");
  });

  const fakeUsdc = { asset_issuer: "GPALSU" };
  const cut = { type: "payment", from: "SENDER", to: "LAIN", amount: "0.5000000", asset_type: "native" };
  const rejectedWith = (reason: string) => expect.objectContaining({ code: "UNSUPPORTED", reason });

  test("token palsu berkode USDC dengan potongan tampil dengan penerbitnya", () => {
    const movements = summarizeMovements([swap(fakeUsdc), cut]);
    expect(movements).toMatchObject({ kind: "cut_only", received: { asset: "USDC:GPALSU" }, cut: 5_000_000n });
    expect(isSupported(toAssetRef("USDC:GPALSU"))).toBe(false);
    expect(isSupported(toAssetRef(`USDC:${USDC}`))).toBe(true);
  });

  test("aset tidak didukung ditolak jika tanpa potongan, untuk orang lain, atau potongannya beda aset", () => {
    const cutInOtherAsset = { ...cut, asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: "GPALSU" };
    for (const operations of [[swap(fakeUsdc)], [swap({ ...fakeUsdc, to: "LAIN" })], [swap(fakeUsdc), cutInOtherAsset]]) {
      expect(() => summarizeMovements(operations)).toThrow(rejectedWith("UNKNOWN_ASSET"));
    }
  });

  test("panggilan kontrak dan order punya alasan sendiri, kontrak didahulukan", () => {
    const [call, order] = [{ type: "invoke_host_function" }, { type: "manage_buy_offer" }];
    expect(() => summarizeMovements([call])).toThrow(rejectedWith("CONTRACT_CALL"));
    expect(() => summarizeMovements([order, call])).toThrow(rejectedWith("CONTRACT_CALL"));
    expect(() => summarizeMovements([order])).toThrow(rejectedWith("DEX_ORDER"));
    expect(summarizeMovements([swap(), order]).kind).toBe("full");
  });

  test("beberapa penukaran dalam satu transaksi dijumlahkan", () => {
    const { sent, received } = summarizeMovements([swap(), swap()]);
    expect([sent.amount, received.amount]).toEqual([200_000_000n, 20_000_000n]);
  });

  test("kiriman ke orang lain memakai path payment terbesar", () => {
    const movements = summarizeMovements([swap({ to: "KECIL", source_amount: "1.0000000" }), swap({ to: "BESAR" })]);
    expect(movements).toMatchObject({ kind: "full", recipient: "BESAR" });
    expect(movements.toOthers).toEqual([{ asset: "native", amount: 10_000_000n, account: "KECIL" }]);
  });
});

test("hash hanya diterima jika 64 karakter heksadesimal", () => {
  expect(parseHash(` ${"AB".repeat(32)} `)).toBe("ab".repeat(32));
  for (const bad of ["", "ab", "g".repeat(64), "a".repeat(65), null, 5]) expect(parseHash(bad)).toBeNull();
});

test("harga dibaca sesuai bit yang menyala", () => {
  // Bits 5 and 13 are set: only USDC and XLM have a price.
  expect(unpackPrices(new Uint8Array([0b0010_0000, 0b0010_0000]), [7n, 9n])).toEqual({ USDC: 7n, XLM: 9n });
});

test("status kontrak dibandingkan dengan harga mainnet", () => {
  expect(compareAnchors([1n, 2n], [1n, 2n])).toBe("stored");
  expect(compareAnchors([1n, 2n], [1n, 3n])).toBe("mismatch");
  expect(compareAnchors([1n, 2n], [1n, null])).toBe("unavailable");
});

test("jumlah Stellar dibaca tanpa kehilangan angka", () => {
  expect(parseAmount("922337203685.4775807")).toBe(9223372036854775807n);
  expect(parseAmount("5")).toBe(50_000_000n);
});

test("permintaan ke-11 dalam satu menit ditolak, menit berikutnya diterima", () => {
  const results = Array.from({ length: 11 }, () => isRateLimited("ip", 60_000));
  expect(results.lastIndexOf(false)).toBe(9);
  expect(isRateLimited("lain", 60_000)).toBe(false);
  expect(isRateLimited("ip", 120_000)).toBe(false);
});

test("bahasa mengikuti pilihan pertama browser, selain Indonesia memakai Inggris", () => {
  expect(langFrom("id-ID,id;q=0.9,en;q=0.8")).toBe("id");
  expect(langFrom("en-US,en;q=0.9,id;q=0.8")).toBe("en");
  expect(langFrom(null)).toBe("en");
});

test("potongan di bawah satu sen tidak pernah ditulis nol", () => {
  expect(displayCutUsd("id", "0.0068")).toBe("< $0,01");
  expect(displayCutUsd("en", "19.7586")).toBe("$19.76");
  expect(displayCutPercent("id", "15.0000")).toBe("15,00%");
  expect(displayCutPercent("en", "0.0012")).toBe("< 0.01%");
});

test("kolom beranda menerima hash atau tautan, tetapi hanya satu transaksi", () => {
  const [hash, other] = ["ab".repeat(32), "cd".repeat(32)];
  const link = `https://stellar.expert/explorer/public/tx/${hash}`;
  for (const text of [hash, `  ${hash.toUpperCase()}\n`, link, `${link}?x=1`, `${link} ${hash}`]) expect(extractHash(text)).toEqual({ hash });
  expect(extractHash(`${hash} ${other}`)).toEqual({ error: "MULTIPLE_HASHES" });
  for (const text of ["", "halo", `${hash}a`, `g${hash}`]) expect(extractHash(text)).toEqual({ error: "NO_HASH" });
});
