import { Account, Contract, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

export const BASE_FEE = "1000000";
const TX_TIMEOUT_SECONDS = 30;

export type Network = { server: rpc.Server; passphrase: string };
export type PriceData = { price: bigint; timestamp: bigint };

export function buildCall(source: Account, network: Network, contractId: string, method: string, args: xdr.ScVal[]) {
  return new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: network.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(TX_TIMEOUT_SECONDS)
    .build();
}

/** Akun kosong yang hanya dipakai sebagai pengirim simulasi; tidak pernah menandatangani apa pun. */
const SIMULATION_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

/** Membaca kontrak lewat simulasi: gratis dan tidak mengubah data. */
export async function readContract<T>(network: Network, contractId: string, method: string, args: xdr.ScVal[]): Promise<T> {
  const tx = buildCall(new Account(SIMULATION_ACCOUNT, "0"), network, contractId, method, args);
  const result = await network.server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(result) || !result.result) {
    throw new Error(`Simulasi ${method} gagal: ${"error" in result ? result.error : "tanpa hasil"}`);
  }
  return scValToNative(result.result.retval) as T;
}
