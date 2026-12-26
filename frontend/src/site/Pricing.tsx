import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mark, usePage } from '../ui';
import { Intro } from './Layout';

const Slider = ({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) => {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 font-semibold"><label htmlFor={id}>{label}</label><span aria-hidden="true" className="text-3xl font-extrabold tabular-nums tracking-tight">{value}</span></div>
      <input id={id} type="range" min={0} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-3 h-8 w-full accent-ink" />
    </div>
  );
};

export default function Pricing() {
  usePage('Pricing', 'Parchwarden is sold as a fixed-price pilot for now. Work out how big yours is and ask for a quote.');
  const [total, setTotal] = useState(20);
  const [critical, setCritical] = useState(6);
  const [sub, setSub] = useState(3);
  const checks = (total - critical) * 9 + (critical - sub) * 18 + sub * 32;
  const change = (t: number, c: number, s: number) => { const cc = Math.min(c, t); setTotal(t); setCritical(cc); setSub(Math.min(s, cc)); };
  const note = `We have about ${total} ICT contracts. ${critical} support critical or important functions, and ${sub} of those may be subcontracted.`;
  return (
    <>
      <Intro title="One fixed price, agreed before we start">Parchwarden is new, so we sell it as a pilot on a set of your own contracts. Work out how big yours would be and we’ll send you a quote.</Intro>
      <section className="bg-copy">
        <div className="wrap grid gap-12 py-14 md:py-20 lg:grid-cols-2 lg:gap-20">
          <div className="space-y-9">
            <Slider label="ICT vendor contracts" value={total} max={100} onChange={(n) => change(Math.max(1, n), critical, sub)} />
            <Slider label="Supporting a critical or important function" value={critical} max={total} onChange={(n) => change(total, n, sub)} />
            <Slider label="Of those, open to subcontracting" value={sub} max={critical} onChange={(n) => change(total, critical, n)} />
          </div>
          <div className="flex flex-col justify-between gap-8 bg-white p-7 sm:p-10">
            <div><p className="text-lead font-semibold">Your pilot would answer</p><p className="mt-2 text-hero font-extrabold tabular-nums" role="status">{checks.toLocaleString('en')}<span className="mt-2 block text-2xl normal-nums tracking-tight">DORA questions, each with a clause or a gap</span></p></div>
            <Link to="/contact" state={{ message: note }} viewTransition className="btn self-start">Ask for a quote for {total} {total === 1 ? 'contract' : 'contracts'}</Link>
          </div>
        </div>
      </section>
      <section className="wrap grid gap-14 py-20 md:py-28 lg:grid-cols-2 lg:gap-20">
        <div><h2 className="text-title font-extrabold">What a pilot includes</h2>
          <ul className="mt-8 space-y-4 text-lg">{['Parchwarden installed on a server you control', 'Help choosing and setting up the AI model', 'A review of the contracts you pick', 'A Word report for each contract', 'A register check, if you have a CSV of your register', 'Your data stays on your server when the pilot ends'].map((t) => <li key={t} className="flex gap-4"><span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded bg-marker"><Mark status="met" /></span>{t}</li>)}</ul></div>
        <div><h2 className="text-title font-extrabold">Questions</h2>
          <div className="mt-6 border-b border-edge">{[
            ['Why isn’t there a price here?', 'We’re still learning what a review is worth to firms of different sizes. You’ll get one fixed figure in writing before any work starts.'],
            ['Do we need our own hardware?', 'You need a server that can run a capable AI model, which usually means a graphics card. It can be in your office, your data centre or a cloud account you control.'],
            ['Does it replace our lawyer?', 'No. It finds and quotes the clauses so your lawyer can start from a list. A person should check every finding.'],
            ['We’re consultants. Can we use it for clients?', 'Yes. Each client gets a separate workspace, and nobody sees one they weren’t invited to.'],
          ].map(([q, a]) => <details key={q} className="group border-t border-edge"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden"><span className="group-hover:underline">{q}</span><svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-45" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></summary><p className="pb-5 text-muted">{a}</p></details>)}</div></div>
      </section>
    </>
  );
}
