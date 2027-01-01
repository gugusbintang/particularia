/** Finds the transaction hash in pasted text, such as an explorer link. */
export function extractHash(text: string): { hash: string } | { error: "NO_HASH" | "MULTIPLE_HASHES" } {
  const found = text.toLowerCase().match(/(?<![0-9a-z])[0-9a-f]{64}(?![0-9a-z])/g);
  const [hash, ...others] = new Set(found);
  if (!hash) return { error: "NO_HASH" };
  return others.length > 0 ? { error: "MULTIPLE_HASHES" } : { hash };
}

/** Returns the hash in lower case, or null if the format is wrong. */
export function parseHash(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const hash = input.trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(hash) ? hash : null;
}
