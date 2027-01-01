// Counts payments to one fee-receiving account on Stellar mainnet.
// Run: node scripts/measure-cuts.mjs
const ACCOUNT = "GABPOTABC2H2KH5KEKDAQOGFDGN4XZQL47WVMH3VS72GMFCKNY345XMP";
// December 21, 2026 12:03 UTC to January 1, 2027 09:54 UTC. Fixed ledgers keep the result repeatable.
const FIRST_LEDGER = 66112642;
const LAST_LEDGER = 66301145;
const FEES = [15, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.25];
const SAMPLE_SIZE = 200;
const HORIZON = "https://horizon.stellar.org";

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(HORIZON + path, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (response?.ok) return (await response.json())._embedded.records;
    if (attempt === 5) throw new Error(`Horizon failed: ${path}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
  }
}

async function paymentsBetween(start, end) {
  const found = [];
  let cursor = start;
  while (true) {
    const page = await get(`/accounts/${ACCOUNT}/payments?order=asc&limit=200&cursor=${cursor}`);
    for (const payment of page) {
      if (BigInt(payment.paging_token) > end) return found;
      found.push(payment);
    }
    if (page.length < 200) return found;
    cursor = page.at(-1).paging_token;
  }
}

/** The published fee that matches the cut, or null. Exact-receive swaps add the fee on top of the swap. */
async function matchFee({ transaction_hash, from }) {
  const operations = await get(`/transactions/${transaction_hash}/operations?limit=100`);
  const paid = operations.filter((op) => op.from === from && op.type.startsWith("path_payment"));
  const sum = (ops) => ops.reduce((total, op) => total + Number(op.source_amount), 0);
  const cuts = paid.filter((op) => op.to === ACCOUNT);
  const total = sum(paid);
  const cut = sum(cuts);
  if (cuts.length !== 1 || total === cut) return null;
  const shares = [(cut / total) * 100, (cut / (total - cut)) * 100];
  return FEES.find((fee) => shares.some((share) => Math.abs(share - fee) <= 0.01)) ?? null;
}

const size = Math.ceil((LAST_LEDGER - FIRST_LEDGER + 1) / 8);
const slices = Array.from({ length: 8 }, (_, i) => [BigInt(FIRST_LEDGER + i * size) << 32n, (BigInt(FIRST_LEDGER + (i + 1) * size) << 32n) - 1n]);
const payments = (await Promise.all(slices.map(([start, end]) => paymentsBetween(start, end))))
  .flat()
  .filter((p) => p.to === ACCOUNT && BigInt(p.paging_token) >> 32n <= BigInt(LAST_LEDGER));

const byAccount = new Map();
for (const { from, asset_code, amount } of payments) {
  const entry = byAccount.get(from) ?? { count: 0, usd: 0 };
  entry.count++;
  if (asset_code === "yUSDC") entry.usd += Number(amount); // yUSDC is counted as one dollar.
  byAccount.set(from, entry);
}
const accounts = [...byAccount.values()].sort((a, b) => a.usd - b.usd);

// Evenly spaced, so every run picks the same payments.
const sample = Array.from({ length: SAMPLE_SIZE }, (_, i) => payments[Math.floor((i * payments.length) / SAMPLE_SIZE)]);
const fees = [];
for (let i = 0; i < sample.length; i += 8) fees.push(...(await Promise.all(sample.slice(i, i + 8).map(matchFee))));

console.log({
  first: payments[0].created_at,
  last: payments.at(-1).created_at,
  payments: payments.length,
  accounts: accounts.length,
  paidFiveTimesOrMore: accounts.filter((a) => a.count >= 5).length,
  paidFiveDollarsOrMore: accounts.filter((a) => a.usd >= 5).length,
  totalUsd: accounts.reduce((total, a) => total + a.usd, 0).toFixed(0),
  medianUsd: accounts[Math.floor(accounts.length / 2)].usd.toFixed(2),
  largestUsd: accounts.at(-1).usd.toFixed(0),
  sampleMatchingAFee: fees.filter((fee) => fee !== null).length,
  sampleAtFifteenPercent: fees.filter((fee) => fee === 15).length,
});
