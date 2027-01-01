# Particularia

> The rate said 0.07%. The real cost was 0.569%. Particularia shows the difference, with proof.

**Your wallet shows the fee before you swap. Particularia shows what actually left your account, and where it went.**

Paste a Stellar transaction hash and get a receipt.

**Try it: [particularia.vercel.app](https://particularia.vercel.app)**

![Particularia receipt showing a total cost of $0.3181](docs/receipt.png)

## The problem

When you swap assets, you see the amount you received. Your wallet may show its fee before you swap. Afterwards, it is hard to see everything that left your account. The cost comes from two places:

- **The rate:** you may get less than the market price.
- **Cuts sent to other accounts:** part of your money can leave in the same transaction.

Here is a real mainnet swap of 500 XLM to USDC:

| What you look at | Cost |
|---|---|
| The exchange rate alone | 0.07% |
| The whole transaction, including 2.5 XLM sent to another account | **0.569%, or $0.32** |

Particularia shows the second number, in dollars, with a plain label.

## Why it matters

We measured one fee-receiving account on Stellar mainnet from December 21, 2026 to January 1, 2027:

- 2,080 accounts paid it 10,568 times, about $5,300 in total.
- 379 of them paid five times or more.
- In a sample of 200 payments, 196 matched LOBSTR's published swap fees, and 57 matched the 15% fee.

Most cuts are small: the median account paid $0.10. The large ones are where a receipt helps most.

This shows that people pay these cuts. It does not show that they already use Particularia.

Run it yourself: `node scripts/measure-cuts.mjs`

Account: GABPOTABC2H2KH5KEKDAQOGFDGN4XZQL47WVMH3VS72GMFCKNY345XMP

## Who it is for

1. People who buy small or new tokens in a Stellar wallet and want to know where their money went.
2. Wallet teams that want to show their costs openly.

We have not tested this with users yet. These are our starting assumptions.

## How it works

1. **Read the transaction.** Particularia gets every payment in the transaction from Stellar mainnet and adds up what left the sender and what came back.
2. **Get the reference price.** It reads the Reflector oracle price from just before the transaction. For older transactions, it recovers the same price from the ledger history and links to the transaction that published it.
3. **Calculate the cost.** All math uses whole numbers (`BigInt`), so the same hash always gives the same result.

   ```text
   fair value = total sent × (price of sent asset ÷ price of received asset)
   cost       = 1 − (total received ÷ fair value)
   ```

4. **Give it a label.** The cost is also checked against the next price, 5 minutes later.

   | Label | Meaning |
   |---|---|
   | Fair | Below 0.5% |
   | A bit high | 0.5% to 2% |
   | Expensive | Above 2% |
   | Borderline | The two prices give different labels |
   | Provisional | The next price is not published yet; the receipt updates by itself |

5. **Show the cut when the rate is unknown.** If an asset has no reference price, the receipt shows the share that was sent to other accounts, and says "Rate not checked" instead of giving a label.
6. **Anchor the price.** A Soroban contract reads the price directly from the oracle and stores it. Callers choose only the asset and the time. They can never send a price. The receipt appears first, and the price is stored right after.

![Particularia home page with four example transactions](docs/home.png)

## Key features

- **Total cost in dollars**, with the rate and cuts to other accounts counted together.
- **Four real transactions** on the home page, ready to click.
- **Swaps and transfers:** works when you swap for yourself or send to someone else.
- **Proof for every price:** each price links to the Reflector transaction that published it.
- **A link for every receipt:** open `/r/{hash}` directly. The link preview shows the label and the total cost.
- **"View receipt" button for wallets:** copy one line of HTML and add it to any app.
- **Where a cut may come from:** when a cut matches one of LOBSTR's published swap fees, the receipt says so and links to the fee page.
- **Cuts on other assets:** when a swap uses an asset without a reference price, you still see what percentage went to other accounts.
- **Real assets only for rates:** XLM, USDC and EURC are checked by code and issuer. A token that only copies the name is shown with its issuer and gets no rate label.
- **An open price contract:** other Soroban contracts can call `get(asset, timestamp)` to read stored prices.
- **English and Indonesian:** the app follows the browser language.
- **Paste a hash or an explorer link:** both open the same receipt.
- **An API:** any website or server can read a receipt as JSON.

## API

```bash
curl https://particularia.vercel.app/api/receipt \
  -H "content-type: application/json" \
  -d '{"hash": "e4ce8bb36858a8010ac5bc73bdb72e51496fb0004e9d0bc966dccfddff4ff6b7"}'
```

Part of the answer:

```json
{
  "kind": "cut_only",
  "status": "final",
  "sent": { "asset": "XLM", "issuer": null, "amount": "1176.4705882" },
  "cutMatch": { "fee": "15", "basis": "total", "asOf": "2026-07-24" },
  "cutPercent": "15.0000",
  "cutUsd": "19.7586"
}
```

`kind` is `full` when the rate can be checked, and `cut_only` when it cannot. `cutMatch` is `null` when the cut does not match a published fee. Browsers can call this from any website. The limit is 10 requests per minute.

## How to run

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/gugusbintang/particularia.git
cd particularia
npm install
npm run dev
```

Open http://localhost:3000 and click an example. No keys or accounts are needed: the server creates its own free testnet account to store prices.

### Tests

```bash
npm test
npm run test:live
cd contracts && cargo test
```

`npm test` replays real mainnet transactions saved in the repo. `npm run test:live` checks the prices against the oracle and writes to the testnet contract.

## Limitations

- Rates are checked for XLM, USDC and EURC only. For other assets, the receipt shows only what was sent to other accounts.
- Swaps through Soroban contracts and DEX orders are not supported yet.
- Reference prices come from one oracle, Reflector. If it is wrong, the rate on the receipt is wrong too.
- Prices are stored on testnet, while transactions are read from mainnet.
- We cannot tell who owns an account that received a cut. When a cut matches a published wallet fee, we say so, but a match is not proof.

## Tech stack

| Part | Tools |
|---|---|
| Web app and API | Next.js 16, React 19, TypeScript |
| Stellar data | Horizon, Stellar RPC, `@stellar/stellar-sdk` 17.5 |
| Prices | Reflector oracle |
| Smart contract | Rust, `soroban-sdk` 30.1 |
| Tests | Vitest, Cargo, GitHub Actions |

## Hackathon requirements

Built for **Stellar Hacks: Full Orbit**.

| Item | Where |
|---|---|
| Live app | [particularia.vercel.app](https://particularia.vercel.app) |
| Contract on Stellar testnet | [`CDWUXLOGCECWVNMI4QHD4CUVXL5K4BGEWFCR4UDBMR4HG6F64UYX44KJ`](https://stellar.expert/explorer/testnet/contract/CDWUXLOGCECWVNMI4QHD4CUVXL5K4BGEWFCR4UDBMR4HG6F64UYX44KJ) |
| Contract source | [`contracts/price-anchor`](contracts/price-anchor/src/lib.rs) |
| Oracle integration | [`lib/reflector.ts`](lib/reflector.ts) |
| Cost rules | [`lib/movements.ts`](lib/movements.ts) and [`lib/cost.ts`](lib/cost.ts) |

## License

[MIT](LICENSE)
