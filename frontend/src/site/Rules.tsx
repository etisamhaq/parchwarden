import { useState } from 'react';
import { Notice, usePage } from '../ui';
import { Intro, Invite } from './Layout';
import { GROUPS, RULES } from './rules';

export default function Rules() {
  usePage('DORA contract rules', 'The 32 contract rules from DORA Article 30 and Delegated Regulation 2025/532 in plain English, with draft wording for each.');
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = RULES.filter((r) => words.every((w) => `${r.title} ${r.reference} ${r.requirement} ${r.clause}`.toLowerCase().includes(w)));
  return (
    <>
      <Intro title="The 32 rules we check, in plain English">They come from DORA Article 30 and Delegated Regulation (EU) 2025/532 on subcontracting. Open a rule to see what it asks for and wording you could start from.</Intro>
      <div className="wrap pb-24">
        <div className="grid items-start gap-5 md:grid-cols-[1fr_1.4fr]">
          <label className="font-semibold">Search the rules<input type="search" className="field mt-2 font-normal" placeholder="Try audit, exit or location" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <Notice>These are our own summaries and draft clauses. A lawyer hasn’t approved them yet, so don’t rely on them for a real contract.</Notice>
        </div>
        <p role="status" className="mt-6 text-sm text-muted">{found.length === RULES.length ? 'Showing all 32 rules' : `${found.length} ${found.length === 1 ? 'rule matches' : 'rules match'}`}</p>
        {found.length === 0 && <p className="mt-8 text-lg">No rule mentions that. <button className="link" onClick={() => setQuery('')}>Show all rules</button></p>}
        {GROUPS.map((g) => {
          const rules = found.filter((r) => r.applies_to === g.key);
          return rules.length > 0 && (
            <section key={g.key} className="mt-12 grid gap-x-16 gap-y-4 lg:grid-cols-[1fr_2.4fr]">
              <h2 className="text-2xl font-extrabold tracking-tight lg:sticky lg:top-28 lg:self-start">{g.title}</h2>
              <div className="border-b border-edge">{rules.map((r) => (
                <details key={r.id} className="group border-t border-edge">
                  <summary className="flex cursor-pointer list-none items-baseline gap-4 py-4 [&::-webkit-details-marker]:hidden"><span className="text-lg font-semibold group-hover:underline">{r.title}</span><span className="ml-auto shrink-0 text-right text-sm text-muted">{r.reference.split(';')[0]}</span><svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 self-center transition-transform group-open:rotate-45" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></summary>
                  <div className="max-w-2xl pb-6"><p>{r.requirement}</p><p className="mt-4 text-sm font-semibold">Draft wording</p><p className="mt-1.5 bg-mist p-4 font-contract text-lg leading-relaxed">{r.clause}</p></div>
                </details>))}</div>
            </section>
          );
        })}
      </div>
      <Invite title="Which of these do your contracts miss?" />
    </>
  );
}
