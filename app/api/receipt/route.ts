import { anchorQuote } from "@/lib/anchor.ts";
import { ERROR_STATUS, ReceiptError } from "@/lib/errors.ts";
import { parseHash } from "@/lib/hash.ts";
import { langFrom, TEXT, type Lang } from "@/lib/i18n.ts";
import { getQuote } from "@/lib/quote.ts";
import { isRateLimited } from "@/lib/rate-limit.ts";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const hash = parseHash(body?.hash);
    if (!hash) throw new ReceiptError("INVALID_HASH", "INVALID_HASH");

    const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (isRateLimited(client)) throw new ReceiptError("RATE_LIMITED", "RATE_LIMITED");

    const quote = await getQuote(hash);
    const anchor = quote.kind === "full" ? await anchorQuote(quote) : null;
    return Response.json({ ...quote, anchor });
  } catch (error) {
    return errorResponse(error, langFrom(request.headers.get("accept-language")));
  }
}

function errorResponse(error: unknown, lang: Lang) {
  if (!(error instanceof ReceiptError)) console.error(error);
  const { code, reason } = error instanceof ReceiptError ? error : new ReceiptError("UPSTREAM_DOWN", "UPSTREAM_DOWN");
  return Response.json({ error: { code, message: TEXT[lang].errors[reason] } }, { status: ERROR_STATUS[code] });
}
