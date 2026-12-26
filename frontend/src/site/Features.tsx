import { KeyboardEvent, useRef, useState } from 'react';
import { Badge, Mark, usePage } from '../ui';
import { Intro, Invite } from './Layout';

const Panel = ({ children }: { children: React.ReactNode }) => <div className="bg-white p-5 shadow-[0_24px_50px_-28px_#0E352E80] sm:p-7">{children}</div>;

function Upload() {
  return <Panel><p className="text-lg font-bold">Northfield Hosting: Hosting Agreement</p><ul className="mt-4 divide-y divide-edge">{[['Hosting-Agreement.pdf', '14 pages'], ['Schedule-2-service-levels.docx', ''], ['Amendment-1-scanned.pdf', '3 pages, read with text recognition']].map(([a, b]) => <li key={a} className="flex flex-wrap justify-between gap-2 py-3"><span className="font-semibold">{a}</span><span className="text-sm text-muted">{b}</span></li>)}</ul></Panel>;
}
function Check() {
  return <Panel><Badge status="partial" /><p className="mt-3 text-lg font-bold">Audit scope and procedures</p><blockquote className="mt-3 font-contract text-lg leading-relaxed"><span className="stroke stroke-draw">The Customer may audit the Provider once in any twelve-month period, on sixty days’ written notice</span></blockquote><p className="mt-2 text-sm text-muted">Hosting-Agreement.pdf, page 9, clause 6.1</p><p className="mt-4"><strong>Gap:</strong> it gives the frequency and notice, but not the scope or procedure.</p></Panel>;
}
function Decide() {
  const [choice, setChoice] = useState<'' | 'accept' | 'change'>('');
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3"><Badge status={choice === 'change' ? 'met' : 'missing'} /><strong>Transition period on exit</strong></div>
      <p className="mt-3"><strong>Gap:</strong> no clause keeps the service running while you move to another provider.</p>
      {choice === '' && <div className="mt-5 flex flex-wrap gap-3"><button className="btn py-2.5" onClick={() => setChoice('accept')}>Accept</button><button className="btn-line py-2.5" onClick={() => setChoice('change')}>Change to covered</button></div>}
      {choice !== '' && <div role="status" className="pop mt-5 rounded-md bg-mist p-4 text-sm"><p className="flex items-center gap-2 font-semibold"><Mark status="met" />{choice === 'accept' ? 'Confirmed by you' : 'Changed by you. The model said: Missing'}</p>{choice === 'change' && <p className="mt-1">Comment: “Covered by the exit plan in Schedule 5.”</p>}<button className="link mt-2" onClick={() => setChoice('')}>Undo</button></div>}
    </Panel>
  );
}
function Report() {
  return <Panel><p className="text-2xl font-bold">DORA contract review</p><p className="mt-1 text-sm text-muted">Northfield Hosting, Hosting Agreement (ICT-001)</p><table className="mt-5 w-full text-left"><tbody>{([['conflicting', 2], ['missing', 4], ['partial', 3], ['met', 9]] as const).map(([s, n]) => <tr key={s} className="border-t border-edge"><td className="py-2.5"><Badge status={s} /></td><td className="py-2.5 text-right text-lg font-bold tabular-nums">{n}</td></tr>)}</tbody></table><p className="mt-4 text-sm">18 of 18 findings confirmed by a person.</p></Panel>;
}

const STAGES = [
  { name: 'Upload', title: 'Add the contract and everything that changes it', text: 'Upload PDFs, Word files and scans in the order they were signed. Later amendments override earlier terms. Files with unresolved tracked changes are refused, because nobody can say which text applies.', view: Upload },
  { name: 'Check', title: 'Each rule gets an answer and a clause', text: 'Covered, partly covered, missing, or in conflict with DORA. Every answer that relies on the contract shows the exact words, with the page and clause number, highlighted in place.', view: Check },
  { name: 'Decide', title: 'A person has the last word', text: 'Accept a finding or change it and say why. The model’s first answer stays beside yours, so anyone can see later who decided what. Try the buttons.', view: Decide },
  { name: 'Report', title: 'Send a Word report your lawyer can edit', text: 'Findings, quotes, decisions and draft wording for each gap, in a normal Word file. If findings are still waiting for a person, the report says so on the first page.', view: Report },
];

export default function Features() {
  usePage('Features', 'Upload a contract, check it against DORA, decide on each finding and send a Word report. See each step of Parchwarden.');
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + STAGES.length) % STAGES.length;
    setAt(next);
    tabs.current[next]?.focus();
  };
  const stage = STAGES[at];
  return (
    <>
      <Intro title="From signed PDF to a list of clauses to fix">Four steps take you from a folder of contracts to a report you can act on. Here’s what each one looks like.</Intro>
      <section className="bg-copy">
        <div className="wrap py-12 md:py-20">
          <div role="tablist" aria-label="Steps of a review" onKeyDown={keys} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STAGES.map((s, i) => (
              <button key={s.name} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`tab-${i}`} aria-selected={at === i} aria-controls="stage" tabIndex={at === i ? 0 : -1} onClick={() => setAt(i)}
                className={`flex items-baseline gap-3 border-t-4 px-1 py-3 text-left text-xl font-bold transition-colors ${at === i ? 'border-ink' : 'border-ink/25 text-ink/75 hover:border-ink/60'}`}><span className="tabular-nums">{i + 1}</span>{s.name}</button>
            ))}
          </div>
          <div id="stage" role="tabpanel" aria-labelledby={`tab-${at}`} className="mt-10 grid items-center gap-10 md:min-h-[24rem] lg:grid-cols-2 lg:gap-16">
            <div><h2 className="text-title font-extrabold">{stage.title}</h2><p className="mt-5 max-w-xl text-lead">{stage.text}</p></div>
            <stage.view key={at} />
          </div>
        </div>
      </section>
      <section className="wrap grid gap-12 py-20 md:py-28 lg:grid-cols-2 lg:gap-20">
        <div><h2 className="text-title font-extrabold">Check your DORA register against what you signed</h2><p className="mt-5 text-lead text-muted">Import your register as a CSV. Parchwarden looks for each provider, subcontractor, location and amount in the matching contract. This part uses no AI.</p></div>
        <ul className="self-center text-lg">{([['Provider', 'Northfield Hosting B.V.', true], ['Data location', 'Amsterdam', true], ['Annual value', '120000.00 EUR', true], ['Subcontractor', 'CloudNine Ltd', false]] as const).map(([k, v, ok]) => <li key={k} className="flex items-center gap-4 border-b border-edge py-3.5"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded ${ok ? 'bg-[#CDEBDD] text-[#0B4F39]' : 'bg-redline text-white'}`}><Mark status={ok ? 'met' : 'conflicting'} /></span><span className="w-32 shrink-0 text-base text-muted">{k}</span><span className="min-w-0 break-words font-semibold">{v}{!ok && <span className="block text-sm font-medium text-redline">Not found in the contract</span>}</span></li>)}</ul>
      </section>
      <section className="bg-mist">
        <div className="wrap py-20 md:py-28">
          <h2 className="text-title font-extrabold">Also included</h2>
          <dl className="mt-10 grid gap-x-16 gap-y-8 md:grid-cols-2">
            {[['Separate workspaces', 'Consultants can keep each client apart. Nobody sees a workspace they weren’t invited to.'],
              ['Three roles', 'Owners manage people and deletion, reviewers do the work, and viewers can only read.'],
              ['Activity log', 'Owners see who uploaded, reviewed, decided and deleted, and when.'],
              ['Automatic deletion', 'Each contract has an end date. When it comes, the text and findings are deleted.'],
              ['Out-of-date warnings', 'If someone adds an amendment after a review, the old result says it no longer matches.'],
              ['Seven scan languages', 'English, German, French, Italian, Dutch, Portuguese and Spanish scans can be read.']].map(([t, d]) => <div key={t} className="border-t-2 border-ink pt-4"><dt className="text-xl font-bold">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div>)}
          </dl>
        </div>
      </section>
      <Invite title="See it on your own contracts" />
    </>
  );
}
