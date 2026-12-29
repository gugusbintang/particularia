import { ReceiptError } from "./errors.ts";

export const UPSTREAM_TIMEOUT_MS = 10_000;

export function upstreamDown(cause: unknown): ReceiptError {
  console.error("Sumber data Stellar gagal:", cause);
  return new ReceiptError("UPSTREAM_DOWN", "Data Stellar sedang tidak bisa dibaca.");
}
