const AMOUNT_DECIMALS = 7;

export function parseAmount(text: string): bigint {
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole + fraction.padEnd(AMOUNT_DECIMALS, "0"));
}

export function formatAmount(value: bigint): string {
  return formatFixed(value, AMOUNT_DECIMALS);
}

export function formatFixed(value: bigint, decimals: number): string {
  const digits = (value < 0n ? -value : value).toString().padStart(decimals + 1, "0");
  return `${value < 0n ? "-" : ""}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}

/** "1234.5000000" menjadi "1.234,5" untuk pembaca Indonesia. */
export function displayNumber(text: string, minDecimals = 0, maxDecimals = 7): string {
  return Number(text).toLocaleString("id-ID", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}

/** Biaya negatif berarti pengguna menerima lebih dari nilai wajar. */
export function displayUsd(text: string): string {
  const amount = displayNumber(text.replace("-", ""), 2, 4);
  return text.startsWith("-") ? `-$${amount}` : `$${amount}`;
}

export function shorten(id: string): string {
  return `${id.slice(0, 4)}…${id.slice(-4)}`;
}
