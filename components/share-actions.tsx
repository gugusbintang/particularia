"use client";

import { useState } from "react";
import { TEXT, type Lang } from "@/lib/i18n.ts";

export function ShareActions({ hash, lang }: { hash: string; lang: Lang }) {
  const text = TEXT[lang];
  const [status, setStatus] = useState("");

  async function copy(successMessage: string, toText: (url: string) => string) {
    try {
      await navigator.clipboard.writeText(toText(`${location.origin}/r/${hash}`));
      setStatus(successMessage);
    } catch {
      setStatus(text.copyDenied);
    }
  }

  return (
    <div className="share">
      <button type="button" onClick={() => copy(text.linkCopied, (url) => url)}>
        {text.copyLink}
      </button>
      <button type="button" onClick={() => copy(text.htmlCopied, (url) => `<a href="${url}">${text.viewReceipt}</a>`)}>
        {text.copyHtml}
      </button>
      <p role="status">{status}</p>
    </div>
  );
}
