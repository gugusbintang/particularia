"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Anchor, AnchorState } from "@/lib/anchor.ts";
import type { ErrorCode } from "@/lib/errors.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";
import type { CutQuote, FullQuote } from "@/lib/quote.ts";
import { CutReceipt } from "./cut-receipt.tsx";
import { Receipt } from "./receipt.tsx";

const PRICE_STEP_MS = 1_500;
const RECHECK_MS = 30_000;

export type ReceiptData = FullQuote & { anchor: Anchor };
type AnyReceipt = ReceiptData | (CutQuote & { anchor: null });
type Failure = { code: ErrorCode; message: string };
type State = { data?: AnyReceipt; failure?: Failure };

const RETRYABLE: ErrorCode[] = ["UPSTREAM_DOWN", "RATE_LIMITED", "PRICE_NOT_FOUND"];

export function ReceiptLoader({ hash, lang }: { hash: string; lang: Lang }) {
  const text = TEXT[lang];
  const [{ data, failure }, setState] = useState<State>({});

  const load = useCallback(async () => {
    const result = await requestReceipt(hash, lang);
    // A failed recheck must not remove a receipt that is already on screen.
    setState((previous) => (result.failure && previous.data ? previous : result));
  }, [hash, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const [anchorState, setAnchorState] = useState<AnchorState>("pending");
  const isAnchorRequested = useRef(false);
  const isFull = data?.kind === "full";
  useEffect(() => {
    if (!isFull || isAnchorRequested.current) return;
    isAnchorRequested.current = true;
    void requestAnchor(hash).then(setAnchorState);
  }, [isFull, hash]);

  const isProvisional = data?.status === "sementara";
  useEffect(() => {
    if (!isProvisional) return;
    const timer = setInterval(load, RECHECK_MS);
    return () => clearInterval(timer);
  }, [isProvisional, load]);

  if (data?.kind === "cut_only") return <CutReceipt data={data} lang={lang} />;
  if (data) return <Receipt data={data} anchorState={anchorState} lang={lang} />;
  if (!failure) return <Loading lang={lang} />;

  const retry = () => {
    setState({});
    void load();
  };
  return (
    <div className="notice paper" role="alert">
      <h1>{text.errorTitles[failure.code]}</h1>
      <p>{failure.message}</p>
      <div className="actions">
        {RETRYABLE.includes(failure.code) && (
          <button type="button" onClick={retry}>
            {text.retry}
          </button>
        )}
        <a href={`https://stellar.expert/explorer/public/tx/${hash}`}>{text.viewExplorer}</a>
        <Link href="/">{text.checkAnother}</Link>
      </div>
    </div>
  );
}

function Loading({ lang }: { lang: Lang }) {
  const [message, setMessage] = useState(TEXT[lang].readingTransaction);
  useEffect(() => {
    const timer = setTimeout(() => setMessage(TEXT[lang].readingPrice), PRICE_STEP_MS);
    return () => clearTimeout(timer);
  }, [lang]);
  return (
    <div className="notice paper" role="status">
      <p>{message}</p>
    </div>
  );
}

async function requestAnchor(hash: string): Promise<AnchorState> {
  try {
    const response = await postHash("/api/anchor", hash);
    const anchor: Anchor | null = response.ok ? await response.json() : null;
    return anchor?.state ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

function postHash(path: string, hash: string): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hash }),
  });
}

async function requestReceipt(hash: string, lang: Lang): Promise<State> {
  try {
    const response = await postHash("/api/receipt", hash);
    const body = await response.json();
    return response.ok ? { data: body } : { failure: body.error };
  } catch {
    return { failure: { code: "UPSTREAM_DOWN", message: TEXT[lang].errors.UPSTREAM_DOWN } };
  }
}
