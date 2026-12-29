export const ERROR_STATUS = {
  INVALID_HASH: 400,
  TX_NOT_FOUND: 404,
  TX_FAILED: 422,
  UNSUPPORTED: 422,
  PRICE_NOT_FOUND: 422,
  RATE_LIMITED: 429,
  UPSTREAM_DOWN: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/** More specific than the error code; the text for each reason is in i18n.ts. */
export type ErrorReason =
  | Exclude<ErrorCode, "UNSUPPORTED" | "PRICE_NOT_FOUND">
  | "NO_SWAP"
  | "CONTRACT_CALL"
  | "DEX_ORDER"
  | "NOT_ONE_TO_ONE"
  | "SAME_ASSET"
  | "UNKNOWN_ASSET"
  | "NO_PRICE"
  | "NO_NEXT_PRICE";

export class ReceiptError extends Error {
  readonly code: ErrorCode;
  readonly reason: ErrorReason;

  constructor(code: ErrorCode, reason: ErrorReason) {
    super(reason);
    this.code = code;
    this.reason = reason;
  }
}
