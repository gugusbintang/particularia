"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { INVALID_HASH_MESSAGE, parseHash } from "@/lib/hash.ts";

export function HashForm() {
  const router = useRouter();
  const [error, setError] = useState("");

  function openReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hash = parseHash(new FormData(event.currentTarget).get("hash"));
    if (!hash) return setError(INVALID_HASH_MESSAGE);
    router.push(`/r/${hash}`);
  }

  return (
    <form className="hash-form" onSubmit={openReceipt} noValidate>
      <label htmlFor="hash">Hash transaksi</label>
      <div>
        <input
          id="hash"
          name="hash"
          autoComplete="off"
          spellCheck={false}
          placeholder="Contoh: c719a790f298…"
          aria-invalid={Boolean(error)}
          aria-describedby="hash-error"
          onChange={() => setError("")}
        />
        <button type="submit">Buat struk</button>
      </div>
      <p id="hash-error" className="form-error" role="alert">
        {error}
      </p>
    </form>
  );
}
