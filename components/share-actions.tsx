"use client";

import { useState } from "react";

export function ShareActions({ hash }: { hash: string }) {
  const [status, setStatus] = useState("");

  async function copy(name: string, toText: (url: string) => string) {
    try {
      await navigator.clipboard.writeText(toText(`${location.origin}/r/${hash}`));
      setStatus(`${name} tersalin.`);
    } catch {
      setStatus("Browser menolak akses salin. Salin alamat dari kolom URL.");
    }
  }

  return (
    <div className="share">
      <button type="button" onClick={() => copy("Tautan", (url) => url)}>
        Salin tautan
      </button>
      <button type="button" onClick={() => copy("Kode HTML", (url) => `<a href="${url}">Lihat struk</a>`)}>
        Salin kode HTML
      </button>
      <p role="status">{status}</p>
    </div>
  );
}
