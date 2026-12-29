import Link from "next/link";
import { HashForm } from "@/components/hash-form.tsx";
import { EXAMPLES } from "@/lib/examples.ts";
import { displayUsd } from "@/lib/format.ts";
import { LABEL_TEXT } from "@/lib/labels.ts";

export default function HomePage() {
  return (
    <div className="home">
      <section className="intro">
        <h1>Lihat biaya tukar yang sebenarnya kamu bayar</h1>
        <p>
          Tempel hash transaksi Stellar. Particularia menjumlahkan selisih kurs dan potongan ke akun lain, lalu
          menunjukkannya dalam dolar.
        </p>
        <HashForm />
      </section>
      <section aria-labelledby="examples">
        <h2 id="examples">Coba dari transaksi asli</h2>
        <ul className="examples">
          {EXAMPLES.map(({ hash, label, title, summary, costUsd }) => (
            <li key={hash}>
              <Link href={`/r/${hash}`} className="paper">
                <strong>{title}</strong>
                <span>{summary}</span>
                <span className="example-cost">
                  <b>{displayUsd(costUsd)}</b>
                  <span className={`tag ${label}`}>{LABEL_TEXT[label]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
