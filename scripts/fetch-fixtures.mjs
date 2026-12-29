// Menyimpan respons Horizon asli untuk tes: node scripts/fetch-fixtures.mjs
import { writeFileSync } from "node:fs";

const HORIZON = "https://horizon.stellar.org";
const REFLECTOR_ADMIN = "GCJ2RDQLOVNOYBD2LELEGEVIDZ3LRLPHGANVOFJZXTUQHKHVZX2LMRFB";
const CASES = {
  a: "c719a790f298d3e8a5a306b0845e42c0a2346a50ecd185efcf8fc68421fd2e4d",
  b: "14ff966da6af823884727cc95c9cee0e03fc77b1b60beab5c02da9a0cfab88db",
  c: "93b44bce57a9e0f79a9dca34897005a5691ef44cc8cf3d90f3aa8e0c7d024bfd",
  d: "4e5c722ef15dd8cb608925ce0c7a533ff7a6073d5e98904ed4a5e5fe6adac4c1",
  e: "d99cf42920a82344d14eb0844bcbd50b518c03fd1241ee550df9e20c7ac8faa6",
};

const get = async (path) => {
  const response = await fetch(HORIZON + path);
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.json();
};
const records = async (path) => (await get(path))._embedded.records;
const pick = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key]]));

await Promise.all(
  Object.entries(CASES).map(async ([name, hash]) => {
    const transaction = await get(`/transactions/${hash}`);
    const cursor = BigInt(transaction.ledger - 90) << 32n;
    const [operations, history] = await Promise.all([
      records(`/transactions/${hash}/operations?limit=200`),
      records(`/accounts/${REFLECTOR_ADMIN}/transactions?cursor=${cursor}&order=asc&limit=10`),
    ]);
    const fixture = {
      transaction: pick(transaction, ["hash", "ledger", "created_at", "successful", "fee_charged"]),
      operations: operations.map(({ _links, ...operation }) => operation),
      history: history.map((record) => pick(record, ["hash", "envelope_xdr", "successful"])),
    };
    writeFileSync(new URL(`../tests/fixtures/${name}.json`, import.meta.url), JSON.stringify(fixture, null, 2) + "\n");
  }),
);
