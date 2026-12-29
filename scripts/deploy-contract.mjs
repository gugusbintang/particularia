// Deploys the contract to testnet: npm run contract:deploy -- contracts/out/price_anchor.wasm
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { Address, Keypair, Networks, Operation, TransactionBuilder, hash, rpc } from "@stellar/stellar-sdk";

const REFLECTOR_TESTNET = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
const server = new rpc.Server("https://soroban-testnet.stellar.org");

const [wasmPath] = process.argv.slice(2);
const secret = process.env.TESTNET_PAYER_SECRET;
if (!wasmPath || !secret) throw new Error("Butuh path file .wasm dan TESTNET_PAYER_SECRET di .env.local.");

const payer = Keypair.fromSecret(secret);
const wasm = readFileSync(wasmPath);

async function submit(operation) {
  const account = await server.getAccount(payer.publicKey());
  const transaction = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(transaction);
  prepared.sign(payer);
  const { hash: txHash } = await server.sendTransaction(prepared);
  const result = await server.pollTransaction(txHash, { attempts: 30 });
  if (result.status !== "SUCCESS") throw new Error(`Transaksi ${txHash}: ${result.status}`);
  return result;
}

await submit(Operation.uploadContractWasm({ wasm }));
const created = await submit(
  Operation.createCustomContract({
    address: Address.fromString(payer.publicKey()),
    wasmHash: hash(wasm),
    salt: randomBytes(32),
    constructorArgs: [Address.fromString(REFLECTOR_TESTNET).toScVal()],
  }),
);
console.log(Address.fromScVal(created.returnValue).toString());
