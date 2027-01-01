"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { extractHash } from "@/lib/hash.ts";
import { TEXT, type Lang } from "@/lib/i18n.ts";

export function HashForm({ lang }: { lang: Lang }) {
  const text = TEXT[lang];
  const router = useRouter();
  const [error, setError] = useState("");

  function openReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = extractHash(String(new FormData(event.currentTarget).get("hash")));
    if ("error" in result) return setError(result.error === "NO_HASH" ? text.errors.INVALID_HASH : text.multipleHashes);
    router.push(`/r/${result.hash}`);
  }

  return (
    <form className="hash-form" onSubmit={openReceipt} noValidate>
      <label htmlFor="hash">{text.hashLabel}</label>
      <div>
        <input
          id="hash"
          name="hash"
          autoComplete="off"
          spellCheck={false}
          placeholder={text.hashPlaceholder}
          aria-invalid={Boolean(error)}
          aria-describedby="hash-error"
          onChange={() => setError("")}
        />
        <button type="submit">{text.createReceipt}</button>
      </div>
      <p id="hash-error" className="form-error" role="alert">
        {error}
      </p>
    </form>
  );
}
