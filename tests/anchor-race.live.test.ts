import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { readOraclePrice, tickBefore } from "../lib/reflector.ts";

const run = promisify(execFile);

const SCRIPT = `
  import { anchorQuote } from "./lib/anchor.ts";
  const [asset, tick, price] = process.argv.slice(1);
  const quote = { sent: { asset }, received: { asset }, price: { tick: Number(tick), sent: price, received: price } };
  console.log((await anchorQuote(quote)).state);
`;

// Two separate processes act like two server instances that share one payer account.
test.runIf(process.env.TESTNET_PAYER_SECRET)("dua proses yang menulis bersamaan sama-sama berhasil", async () => {
  const tick = tickBefore(Date.now() / 1000 - 1200);
  const states = await Promise.all(
    (["XLM", "USDC"] as const).map(async (asset) => {
      const price = String(await readOraclePrice(asset, tick));
      const { stdout } = await run(process.execPath, ["--input-type=module", "-e", SCRIPT, "--", asset, String(tick), price]);
      return stdout.trim();
    }),
  );
  expect(states).toEqual(["stored", "stored"]);
});

test("tanpa kunci di environment, akun sementara tetap bisa menyimpan harga", async () => {
  const tick = tickBefore(Date.now() / 1000 - 1800);
  const price = String(await readOraclePrice("EURC", tick));
  const { TESTNET_PAYER_SECRET: _, ...env } = process.env;
  const { stdout } = await run(process.execPath, ["--input-type=module", "-e", SCRIPT, "--", "EURC", String(tick), price], { env });
  expect(stdout.trim()).toBe("stored");
});
