import { useState } from 'react';
import { Status } from '../api';
import { Badge, LABEL, Mark, TONE } from '../ui';

interface Clause {
  n: string; before?: string; marked: string; after?: string;
  flag?: { status: Status; title: string; ref: string; why: string; fix: string };
}

// A made-up contract. The findings are the kind the product gives, written by hand.
const CLAUSES: Clause[] = [
  { n: '2.1', marked: 'The services are provided from the Netherlands and Ireland.', after: ' Customer data is stored only in Amsterdam and Dublin.',
    flag: { status: 'partial', title: 'Location of services and data', ref: 'DORA Art. 30(2)(b)', why: 'The places are named, but the provider doesn’t have to tell you before it moves.', fix: 'The Provider shall notify the Customer in advance of any intended change to these locations.' } },
  { n: '3.1', marked: 'The Provider shall ensure the availability, authenticity, integrity and confidentiality of Customer data.',
    flag: { status: 'met', title: 'Data protection', ref: 'DORA Art. 30(2)(c)', why: 'All four protections are named, and nothing in the contract takes them away.', fix: '' } },
  { n: '6.1', before: 'The Customer may audit the Provider ', marked: 'once in any twelve-month period, on sixty days’ written notice.',
    flag: { status: 'conflicting', title: 'Audit and inspection rights', ref: 'DORA Art. 30(3)(e)(i)', why: 'Audit rights must be unrestricted for critical services. A yearly limit restricts them.', fix: 'at any time. No other term of this Agreement limits the Customer’s rights of access, inspection and audit.' } },
  { n: '8.2', before: 'On termination the Provider shall ', marked: 'delete all Customer data within ten days.',
    flag: { status: 'conflicting', title: 'Getting your data back', ref: 'DORA Art. 30(2)(d)', why: 'You must be able to recover your data when the contract ends. This clause destroys it.', fix: 'return all Customer data in an easily accessible format, and delete it only once the Customer confirms receipt.' } },
];

/** The opening of the site: a contract page you can check yourself. */
export function MarkedContract() {
  const [open, setOpen] = useState<string | null>('6.1');
  const [fixed, setFixed] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);
  const gaps = CLAUSES.filter((c) => c.flag!.status !== 'met').length;
  const left = gaps - fixed.length;
  return (
    <section aria-label="Try it: a made-up contract with flags" className="relative pr-8 sm:pr-12">
      <div className="relative bg-white pb-6 pl-5 pt-7 shadow-[0_2px_0_#0E352E1f,0_28px_60px_-24px_#0E352E73] sm:pl-9 sm:pt-9">
        <div className="mb-4 pr-5 sm:pr-9">
          <p className="font-contract text-lg font-bold sm:text-xl">Hosting Services Agreement</p>
          <p className="mt-1 text-sm text-muted">A made-up contract. Open a flag to see what it means.</p>
        </div>
        <ol>
          {CLAUSES.map((c) => {
            const f = c.flag!;
            const isOpen = open === c.n;
            const isFixed = fixed.includes(c.n);
            const shown: Status = isFixed ? 'met' : f.status;
            return (
              <li key={c.n} className="relative border-t border-edge/70 py-4 pr-5 sm:pr-9">
                <p className="grid grid-cols-[2.25rem_1fr] font-contract text-[1.03rem] leading-relaxed sm:text-[1.1rem]">
                  <span className="tabular-nums text-muted">{c.n}</span>
                  <span>
                    {c.before}
                    {isFixed && f.status !== 'partial'
                      ? <del className="text-redline decoration-2">{c.marked}</del>
                      : <span className={isOpen ? `stroke stroke-draw ${touched ? '' : 'stroke-first'}` : ''}>{c.marked}</span>}
                    {c.after}
                    {isFixed && <ins className="ml-1 text-[#0B5C42] decoration-2 underline-offset-[3px]">{f.fix}</ins>}
                  </span>
                </p>
                <button
                  type="button" aria-expanded={isOpen} aria-controls={`flag-${c.n}`}
                  onClick={() => { setTouched(true); setOpen(isOpen ? null : c.n); }}
                  className={`absolute left-full top-4 flex h-10 items-center gap-2 rounded-r-md pl-2.5 pr-3 text-sm font-bold transition-[margin,background-color] duration-200 hover:ml-0 ${isOpen ? 'ml-0' : '-ml-2'} ${TONE[shown]}`}
                >
                  <Mark status={shown} className={`h-4 w-4 ${isFixed ? 'pop' : ''}`} />
                  <span className="sr-only">Clause {c.n}: {LABEL[shown]}</span>
                </button>
                <div id={`flag-${c.n}`} className="fold" data-open={isOpen}>
                  <div>
                    <div className="ml-9 mt-3 rounded-md bg-mist p-4 text-sm leading-relaxed">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><Badge status={shown} /><strong>{f.title}</strong><span className="text-muted">{f.ref}</span></div>
                      <p className="mt-2">{isFixed ? 'The new wording is in the clause above. In a real review, your lawyer approves it before it goes to the vendor.' : f.why}</p>
                      {f.fix && <button type="button" className="btn mt-3 px-4 py-2 text-sm" onClick={() => setFixed(isFixed ? fixed.filter((n) => n !== c.n) : [...fixed, c.n])}>{isFixed ? 'Undo the change' : 'Redline this clause'}</button>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <p role="status" className="border-t border-edge/70 pr-5 pt-4 text-sm font-semibold sm:pr-9">
          {left ? `${left} of ${gaps} gaps still open on this page.` : 'All three gaps on this page are redlined. A full review checks up to 32 rules.'}
        </p>
      </div>
    </section>
  );
}
