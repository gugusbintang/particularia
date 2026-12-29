import { headers } from "next/headers";
import Link from "next/link";
import { HashForm } from "@/components/hash-form.tsx";
import { EXAMPLES } from "@/lib/examples.ts";
import { displayNumber, displayUsd } from "@/lib/format.ts";
import { langFrom, TEXT } from "@/lib/i18n.ts";

export default async function HomePage() {
  const lang = langFrom((await headers()).get("accept-language"));
  const text = TEXT[lang];
  return (
    <div className="home">
      <section className="intro">
        <h1>{text.homeTitle}</h1>
        <p>{text.homeIntro}</p>
        <HashForm lang={lang} />
      </section>
      <section aria-labelledby="examples">
        <h2 id="examples">{text.examplesTitle}</h2>
        <ul className="examples">
          {EXAMPLES.map(({ hash, label, kind, sent, received, costUsd }) => (
            <li key={hash}>
              <Link href={`/r/${hash}`} className="paper">
                <strong>{text.examples[kind]}</strong>
                <span>
                  {displayNumber(lang, sent.amount)} {sent.asset} {text.becomes} {displayNumber(lang, received.amount)} {received.asset}
                </span>
                <span className="example-cost">
                  <b>{displayUsd(lang, costUsd)}</b>
                  <span className={`tag ${label}`}>{text.labels[label]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
