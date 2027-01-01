import { anchorQuote } from "@/lib/anchor.ts";
import { answerHash } from "@/lib/api.ts";
import { getQuote } from "@/lib/quote.ts";

export const maxDuration = 60;

/** Prices are always recalculated from the hash. No CORS here, because every write uses our payer account. */
export function POST(request: Request) {
  return answerHash(request, "anchor", async (hash) => {
    const quote = await getQuote(hash);
    return quote.kind === "full" ? anchorQuote(quote) : null;
  });
}
