import type { Lang } from "./i18n.ts";

const AMOUNT_DECIMALS = 7;
const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-US" };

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

/** "1234.5000000" menjadi "1.234,5" dalam bahasa Indonesia dan "1,234.5" dalam bahasa Inggris. */
export function displayNumber(lang: Lang, text: string, minDecimals = 0, maxDecimals = 7): string {
  return Number(text).toLocaleString(LOCALE[lang], {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}

/** Biaya negatif berarti pengguna menerima lebih dari nilai wajar. */
export function displayUsd(lang: Lang, text: string): string {
  const amount = displayNumber(lang, text.replace("-", ""), 2, 4);
  return text.startsWith("-") ? `-$${amount}` : `$${amount}`;
}

/** Two decimals. Tiny amounts are shown as "< 0.01", never as zero. */
export function displayCutPercent(lang: Lang, text: string): string {
  return `${displayAtLeastCent(lang, text, "")}%`;
}

export function displayCutUsd(lang: Lang, text: string): string {
  return displayAtLeastCent(lang, text, "$");
}

function displayAtLeastCent(lang: Lang, text: string, prefix: string): string {
  return Number(text) < 0.01 ? `< ${prefix}${displayNumber(lang, "0.01", 2, 2)}` : `${prefix}${displayNumber(lang, text, 2, 2)}`;
}

export function shorten(id: string): string {
  return `${id.slice(0, 4)}…${id.slice(-4)}`;
}

/** Pembaca Indonesia melihat WIB, pembaca lain melihat UTC. */
export function displayTime(lang: Lang, iso: string): string {
  const [timeZone, zoneName] = lang === "id" ? ["Asia/Jakarta", "WIB"] : ["UTC", "UTC"];
  const time = new Date(iso).toLocaleString(LOCALE[lang], { timeZone, dateStyle: "medium", timeStyle: "short" });
  return `${time} ${zoneName}`;
}
