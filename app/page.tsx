import { headers } from "next/headers";
import Link from "next/link";
import { HashForm } from "@/components/hash-form.tsx";
import { EXAMPLES } from "@/lib/examples.ts";
import { displayCutPercent, displayCutUsd, displayNumber, displayUsd } from "@/lib/format.ts";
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
          {EXAMPLES.map(({ hash, kind, sent, received, ...result }) => (
            <li key={hash}>
              <Link href={`/r/${hash}`} className="paper">
                <strong>{text.examples[kind]}</strong>
                <span>
                  {displayNumber(lang, sent.amount)} {sent.asset} {text.becomes} {displayNumber(lang, received.amount)} {received.asset}
                </span>
                <span className="example-cost">
                  {"label" in result ? (
                    <>
                      <b>{displayUsd(lang, result.costUsd)}</b>
                      <span className={`tag ${result.label}`}>{text.labels[result.label]}</span>
                    </>
                  ) : (
                    <b>
                      {displayCutPercent(lang, result.cutPercent)} · {displayCutUsd(lang, result.cutUsd)}
                    </b>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
