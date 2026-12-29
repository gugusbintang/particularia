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

export class ReceiptError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
