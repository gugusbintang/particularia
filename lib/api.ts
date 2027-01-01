import { ERROR_STATUS, ReceiptError } from "./errors.ts";
import { parseHash } from "./hash.ts";
import { langFrom, TEXT } from "./i18n.ts";
import { isRateLimited } from "./rate-limit.ts";

/** Answers a `{"hash": "…"}` request. Everything else in the body is ignored. Each route has its own rate limit. */
export async function answerHash(
  request: Request,
  route: string,
  work: (hash: string) => Promise<unknown>,
  headers?: HeadersInit,
): Promise<Response> {
  try {
    const body = await request.json().catch(() => null);
    const hash = parseHash(body?.hash);
    if (!hash) throw new ReceiptError("INVALID_HASH", "INVALID_HASH");

    const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (isRateLimited(`${route} ${client}`)) throw new ReceiptError("RATE_LIMITED", "RATE_LIMITED");

    return Response.json(await work(hash), { headers });
  } catch (error) {
    if (!(error instanceof ReceiptError)) console.error(error);
    const { code, reason } = error instanceof ReceiptError ? error : new ReceiptError("UPSTREAM_DOWN", "UPSTREAM_DOWN");
    const message = TEXT[langFrom(request.headers.get("accept-language"))].errors[reason];
    return Response.json({ error: { code, message } }, { status: ERROR_STATUS[code], headers });
  }
}
