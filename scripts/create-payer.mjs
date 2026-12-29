// Membuat akun testnet khusus untuk membayar penyimpanan harga, lalu menaruh kuncinya di .env.local.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";

const ENV_FILE = ".env.local";

if (existsSync(ENV_FILE) && readFileSync(ENV_FILE, "utf8").includes("TESTNET_PAYER_SECRET=")) {
  console.log("TESTNET_PAYER_SECRET sudah ada di .env.local, tidak ada yang diubah.");
  process.exit();
}

const payer = Keypair.random();
const response = await fetch(`https://friendbot.stellar.org?addr=${payer.publicKey()}`);
if (!response.ok) throw new Error(`Friendbot menjawab ${response.status}. Coba lagi sebentar.`);

appendFileSync(ENV_FILE, `TESTNET_PAYER_SECRET=${payer.secret()}\n`);
console.log(`Akun testnet ${payer.publicKey()} siap. Kuncinya ada di .env.local.`);
