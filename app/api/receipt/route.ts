import { anchorQuote } from "@/lib/anchor.ts";
import { ERROR_STATUS, ReceiptError } from "@/lib/errors.ts";
import { INVALID_HASH_MESSAGE, parseHash } from "@/lib/hash.ts";
import { getQuote } from "@/lib/quote.ts";
import { isRateLimited } from "@/lib/rate-limit.ts";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const hash = parseHash(body?.hash);
    if (!hash) throw new ReceiptError("INVALID_HASH", INVALID_HASH_MESSAGE);

    const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (isRateLimited(client)) throw new ReceiptError("RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi dalam satu menit.");

    const quote = await getQuote(hash);
    return Response.json({ ...quote, anchor: await anchorQuote(quote) });
  } catch (error) {
    return errorResponse(error);
  }
}

function errorResponse(error: unknown) {
  if (!(error instanceof ReceiptError)) console.error(error);
  const { code, message } =
    error instanceof ReceiptError ? error : new ReceiptError("UPSTREAM_DOWN", "Data Stellar sedang tidak bisa dibaca.");
  return Response.json({ error: { code, message } }, { status: ERROR_STATUS[code] });
}
