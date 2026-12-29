"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Anchor } from "@/lib/anchor.ts";
import type { ErrorCode } from "@/lib/errors.ts";
import type { Quote } from "@/lib/quote.ts";
import { Receipt } from "./receipt.tsx";

const PRICE_STEP_MS = 1_500;
const RECHECK_MS = 30_000;

export type ReceiptData = Quote & { anchor: Anchor };
type Failure = { code: ErrorCode; message: string };
type State = { data?: ReceiptData; failure?: Failure };

const FAILURE_TITLE: Partial<Record<ErrorCode, string>> = {
  TX_NOT_FOUND: "Transaksi tidak ditemukan",
  UPSTREAM_DOWN: "Data belum terbaca",
  RATE_LIMITED: "Tunggu sebentar",
};
const RETRYABLE: ErrorCode[] = ["UPSTREAM_DOWN", "RATE_LIMITED", "PRICE_NOT_FOUND"];

export function ReceiptLoader({ hash }: { hash: string }) {
  const [{ data, failure }, setState] = useState<State>({});

  const load = useCallback(async () => {
    const result = await requestReceipt(hash);
    // Pengecekan ulang yang gagal tidak boleh menghapus struk yang sudah tampil.
    setState((previous) => (result.failure && previous.data ? previous : result));
  }, [hash]);

  useEffect(() => {
    void load();
  }, [load]);

  const isProvisional = data?.status === "sementara";
  useEffect(() => {
    if (!isProvisional) return;
    const timer = setInterval(load, RECHECK_MS);
    return () => clearInterval(timer);
  }, [isProvisional, load]);

  if (data) return <Receipt data={data} />;
  if (!failure) return <Loading />;

  const retry = () => {
    setState({});
    void load();
  };
  return (
    <div className="notice paper" role="alert">
      <h1>{FAILURE_TITLE[failure.code] ?? "Belum bisa dinilai"}</h1>
      <p>{failure.message}</p>
      <div className="actions">
        {RETRYABLE.includes(failure.code) && (
          <button type="button" onClick={retry}>
            Coba lagi
          </button>
        )}
        <a href={`https://stellar.expert/explorer/public/tx/${hash}`}>Lihat di explorer</a>
        <Link href="/">Periksa hash lain</Link>
      </div>
    </div>
  );
}

function Loading() {
  const [message, setMessage] = useState("Membaca transaksi…");
  useEffect(() => {
    const timer = setTimeout(() => setMessage("Mengambil harga acuan…"), PRICE_STEP_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="notice paper" role="status">
      <p>{message}</p>
    </div>
  );
}

async function requestReceipt(hash: string): Promise<State> {
  try {
    const response = await fetch("/api/receipt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hash }),
    });
    const body = await response.json();
    return response.ok ? { data: body } : { failure: body.error };
  } catch {
    return { failure: { code: "UPSTREAM_DOWN", message: "Data Stellar sedang tidak bisa dibaca." } };
  }
}
