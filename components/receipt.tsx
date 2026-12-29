import Link from "next/link";
import type { ReactNode } from "react";
import type { AnchorState } from "@/lib/anchor.ts";
import type { Label } from "@/lib/cost.ts";
import { displayNumber, displayUsd, shorten } from "@/lib/format.ts";
import { LABEL_TEXT } from "@/lib/labels.ts";
import type { ReceiptData } from "./receipt-loader.tsx";
import { ShareActions } from "./share-actions.tsx";

const EXPLORER = "https://stellar.expert/explorer";

const LABEL_NOTE: Record<Label, string> = {
  wajar: "Biaya totalnya di bawah 0,5% dari nilai wajar.",
  agak_mahal: "Biaya totalnya antara 0,5% dan 2% dari nilai wajar.",
  mahal: "Biaya totalnya di atas 2% dari nilai wajar.",
  di_ambang: "Harga sebelum dan sesudah transaksi memberi label yang berbeda.",
  sementara: "Menunggu harga berikutnya terbit. Struk ini dicek ulang tiap 30 detik.",
};

const ANCHOR_NOTE: Record<AnchorState, string> = {
  stored: "Tersimpan di kontrak",
  unavailable: "Belum tersimpan di kontrak",
  mismatch: "Harga di kontrak testnet berbeda dari mainnet",
};

export function Receipt({ data }: { data: ReceiptData }) {
  const { sent, received, fairAmount, toOthers, recipient, price, anchor, label } = data;
  return (
    <article className="paper receipt">
      <p className="receipt-brand">Particularia</p>
      <p className="receipt-meta">
        {displayTime(data.createdAt)}
        <br />
        <a href={`${EXPLORER}/public/tx/${data.hash}`}>{shorten(data.hash)}</a>
      </p>

      <h1>
        <span>Biaya total</span>
        <b>{displayUsd(data.costUsd)}</b>
        <span>{displayNumber(data.costPercent, 2, 4)}% dari nilai wajar</span>
      </h1>
      <p className={`stamp ${label}`}>{LABEL_TEXT[label]}</p>
      <p className="receipt-note">{LABEL_NOTE[label]}</p>

      <Rows title="Rincian">
        <Row name="Total keluar" value={money(sent)} />
        {toOthers.map((transfer) => (
          <Row
            key={`${transfer.account}${transfer.amount}`}
            name={
              <>
                Dikirim ke akun lain
                <small>{shorten(transfer.account)}, termasuk dalam total</small>
              </>
            }
            value={money(transfer)}
          />
        ))}
        <Row name="Nilai wajar" value={money({ asset: received.asset, amount: fairAmount })} />
        <Row
          name={
            <>
              Diterima
              {recipient && <small>oleh {shorten(recipient)}</small>}
            </>
          }
          value={money(received)}
        />
      </Rows>

      <Rows title={`Kurs, ${received.asset} per ${sent.asset}`}>
        <Row name="Kurs kamu" value={rate(received.amount, sent.amount)} />
        <Row name="Kurs acuan" value={rate(fairAmount, sent.amount)} />
        {data.range.length > 1 && <Row name="Rentang biaya total" value={data.range.map((p) => `${displayNumber(p, 2, 4)}%`).join(" – ")} />}
        <Row name="Biaya jaringan, terpisah" value={money({ asset: "XLM", amount: data.networkFee })} />
      </Rows>

      <Rows title="Sumber harga">
        <Row name="Reflector" value={displayTime(new Date(price.tick * 1000).toISOString())} />
        {price.proofTx && (
          <Row name="Bukti harga" value={<a href={`${EXPLORER}/public/tx/${price.proofTx}`}>{shorten(price.proofTx)}</a>} />
        )}
        <Row name={ANCHOR_NOTE[anchor.state]} value={<a href={`${EXPLORER}/testnet/contract/${anchor.contractId}`}>{shorten(anchor.contractId)}</a>} />
      </Rows>

      <p className="receipt-note">Biaya di luar Stellar tidak termasuk.</p>
      <ShareActions hash={data.hash} />
      <Link href="/" className="again">
        Periksa hash lain
      </Link>
    </article>
  );
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rows">
      <h2>{title}</h2>
      <dl>{children}</dl>
    </section>
  );
}

function Row({ name, value }: { name: ReactNode; value: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function money({ asset, amount }: { asset: string; amount: string }) {
  return `${displayNumber(amount, 2)}\u00a0${asset}`;
}

function rate(received: string, sent: string) {
  return displayNumber(String(Number(received) / Number(sent)), 6, 6);
}

function displayTime(iso: string) {
  return `${new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })} WIB`;
}
