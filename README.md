# Particularia

> The rate said 0.07%. The real cost was 0.569%. Particularia shows the difference, with proof.

**Paste a Stellar transaction hash. Get a receipt that shows what the swap really cost.**

**Try it: [particularia.vercel.app](https://particularia.vercel.app)**

![Particularia receipt showing a total cost of $0.3181](docs/receipt.png)

## The problem

When you swap assets, you see the amount you received. You do not see how much you lost along the way. That cost hides in two places:

- **The rate:** you may get less than the market price.
- **Cuts sent to other accounts:** part of your money can leave in the same transaction.

Here is a real mainnet swap of 500 XLM to USDC:

| What you look at | Cost |
|---|---|
| The exchange rate alone | 0.07% |
| The whole transaction, including 2.5 XLM sent to another account | **0.569%, or $0.32** |

Particularia shows the second number, in dollars, with a plain label.

## Who it is for

1. People who swap assets in a Stellar wallet and want to know what it cost.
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
6. **Anchor the price.** A Soroban contract reads the price directly from the oracle and stores it. Callers choose only the asset and the time. They can never send a price.

![Particularia home page with four example transactions](docs/home.png)

## Key features

- **Total cost in dollars**, with the rate and cuts to other accounts counted together.
- **Four real transactions** on the home page, ready to click.
- **Swaps and transfers:** works when you swap for yourself or send to someone else.
- **Proof for every price:** each price links to the Reflector transaction that published it.
- **A link for every receipt:** open `/r/{hash}` directly. The link preview shows the label and the total cost.
- **"View receipt" button for wallets:** copy one line of HTML and add it to any app.
- **Cuts on other assets:** when a swap uses an asset without a reference price, you still see what percentage went to other accounts.
- **Real assets only for rates:** XLM, USDC and EURC are checked by code and issuer. A token that only copies the name is shown with its issuer and gets no rate label.
- **An open price contract:** other Soroban contracts can call `get(asset, timestamp)` to read stored prices.
- **English and Indonesian:** the app follows the browser language.
- **An API:** send `POST /api/receipt` with `{"hash": "…"}` to get the full receipt as JSON.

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
- We cannot tell who owns an account that received a cut, or why it was paid.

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
