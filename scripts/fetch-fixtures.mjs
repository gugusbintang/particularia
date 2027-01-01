// Saves real Horizon responses for the tests: node scripts/fetch-fixtures.mjs
import { writeFileSync } from "node:fs";

const HORIZON = "https://horizon.stellar.org";
const REFLECTOR_ADMIN = "GCJ2RDQLOVNOYBD2LELEGEVIDZ3LRLPHGANVOFJZXTUQHKHVZX2LMRFB";
const CASES = {
  a: "c719a790f298d3e8a5a306b0845e42c0a2346a50ecd185efcf8fc68421fd2e4d",
  b: "14ff966da6af823884727cc95c9cee0e03fc77b1b60beab5c02da9a0cfab88db",
  c: "93b44bce57a9e0f79a9dca34897005a5691ef44cc8cf3d90f3aa8e0c7d024bfd",
  d: "4e5c722ef15dd8cb608925ce0c7a533ff7a6073d5e98904ed4a5e5fe6adac4c1",
  e: "d99cf42920a82344d14eb0844bcbd50b518c03fd1241ee550df9e20c7ac8faa6",
  f: "e4ce8bb36858a8010ac5bc73bdb72e51496fb0004e9d0bc966dccfddff4ff6b7",
  g: "4514dd9d9d15e3d12451f0b41e397f2347f2bdcf2b3cf1098e65a9fbec5f548f",
  h: "f28ce01752eb2b4ffe9bcaa5f62a76f95c99e2c1b80a68c3c7744c86383c533e",
  j: "1bda1b7ba95e24a623b5a82edf65ec7aee9d78044fafe4d1fe6f838efd2c07e5",
  k: "d8f342cb062817468d266b1a06e0fed5826259e94d862822c70b8ff3961c8a8c",
  l: "f01333d5f6a41a986fc7048c74bd003ec7888cf205d75e55e822ad34305dd0e9",
  m: "411b4518f26a0384cf759de5bdf584e8d70c45ca14a3ae17dda1455bb87dcd1a",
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
