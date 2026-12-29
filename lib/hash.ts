export const INVALID_HASH_MESSAGE = "Hash harus 64 karakter, berisi angka dan huruf a–f.";

/** Mengembalikan hash dalam huruf kecil, atau null jika formatnya salah. */
export function parseHash(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const hash = input.trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(hash) ? hash : null;
}
