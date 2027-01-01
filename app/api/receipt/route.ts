import { pendingAnchor } from "@/lib/anchor.ts";
import { answerHash } from "@/lib/api.ts";
import { getQuote } from "@/lib/quote.ts";

/** Any website may read receipts from the browser. */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST",
  "access-control-allow-headers": "content-type",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Does not wait for the testnet contract. The browser asks /api/anchor to store the price afterwards. */
export function POST(request: Request) {
  const work = async (hash: string) => {
    const quote = await getQuote(hash);
    return { ...quote, anchor: quote.kind === "full" ? pendingAnchor() : null };
  };
  return answerHash(request, "receipt", work, CORS);
}
