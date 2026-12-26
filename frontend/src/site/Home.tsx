import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, usePage, YesNo } from '../ui';
import { Boundary } from './Boundary';
import { Invite } from './Layout';
import { MarkedContract } from './MarkedContract';
import { applies, GROUPS, RULES } from './rules';

export default function Home() {
  usePage('Parchwarden', 'Parchwarden checks ICT vendor contracts against DORA Article 30 and shows the clause behind every finding, on a server you control.');
  return (
    <>
      <section className="relative bg-[linear-gradient(#F5C6D0_0_calc(100%-7rem),#fff_0)]">
        <div className="wrap grid gap-12 pb-10 pt-8 lg:grid-cols-[1fr_1.12fr] lg:gap-14 lg:pt-14">
          <div className="lg:sticky lg:top-32 lg:self-start lg:pb-40">
            <h1 className="text-hero font-extrabold">See where your vendor contracts fall short of DORA</h1>
            <p className="mt-6 max-w-lg text-lead">Parchwarden reads an ICT contract, checks it against Article 30 and shows you the clause behind every finding. It runs on a server you control, so your contracts stay with you.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/contact" viewTransition className="btn">Ask for a pilot</Link><Link to="/features" viewTransition className="btn-line">See how it works</Link></div>
          </div>
          <MarkedContract />
        </div>
      </section>
      <RulePicker />
      <section className="on-ink bg-ink text-white">
        <div className="wrap py-20 md:py-28">
          <h2 className="max-w-3xl text-title font-extrabold">Your contracts are confidential. We built it so they stay that way.</h2>
          <p className="mb-10 mt-5 max-w-2xl text-lead text-white/85">There’s no cloud AI in the standard install. If the model on your server is down, the review stops. It never goes looking for another one.</p>
          <Boundary />
          <p className="mt-8"><Link to="/security" viewTransition className="link decoration-marker">Read how the data is handled</Link></p>
        </div>
      </section>
      <Doubt />
      <Invite />
    </>
  );
}

function RulePicker() {
  const [critical, setCritical] = useState(true);
  const [sub, setSub] = useState(false);
  const count = RULES.filter((r) => applies(r, critical, sub)).length;
  return (
    <section className="wrap grid gap-12 py-20 md:py-28 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
      <div className="lg:sticky lg:top-32 lg:self-start">
        <h2 className="text-title font-extrabold">Two answers decide which rules apply</h2>
        <p className="mt-5 text-lead text-muted">DORA asks more of a contract when the service matters more. Try it with one of yours in mind.</p>
        <div className="mt-8 space-y-6">
          <YesNo name="home-critical" legend="Does it support a critical or important function?" value={critical} onChange={(v) => { setCritical(v); if (!v) setSub(false); }} />
          <fieldset disabled={!critical} className="disabled:opacity-50"><YesNo name="home-sub" legend="May the vendor subcontract it?" value={sub} onChange={setSub} /></fieldset>
        </div>
        <p className="mt-8 flex items-baseline gap-3" role="status"><span key={count} className="pop inline-block text-7xl font-extrabold tabular-nums tracking-tighter">{count}</span><span className="text-lg font-semibold">rules to check</span></p>
      </div>
      <div className="space-y-9">
        {GROUPS.map((g) => (
          <div key={g.key}>
            <h3 className="mb-3 font-bold">{g.title}</h3>
            <ul className="flex flex-wrap gap-2">
              {RULES.filter((r) => r.applies_to === g.key).map((r) => {
                const on = applies(r, critical, sub);
                return <li key={r.id} className={`rounded px-3 py-1.5 text-sm font-medium transition-colors duration-300 ${on ? 'bg-marker text-ink' : 'bg-mist text-muted'}`}>{r.title}<span className="sr-only">{on ? ', applies' : ', doesn’t apply'}</span></li>;
              })}
            </ul>
          </div>
        ))}
        <p><Link to="/rules" viewTransition className="link">Read all 32 rules with draft wording</Link></p>
      </div>
    </section>
  );
}

const Doubt = () => (
  <section className="wrap py-20 md:py-28">
    <h2 className="max-w-3xl text-title font-extrabold">When it isn’t sure, it tells you</h2>
    <p className="mt-5 max-w-2xl text-lead text-muted">AI models make things up. A tool that hides that is worse than no tool, so Parchwarden checks the model’s work before you see it.</p>
    <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-[1.25fr_1fr]">
      <div>
        <figure className="rounded-lg bg-mist p-6 sm:p-8">
          <p className="text-sm font-semibold text-muted">The model answered “covered” and quoted</p>
          <blockquote className="mt-3 font-contract text-xl leading-relaxed sm:text-2xl"><del className="struck decoration-redline decoration-[3px]">The Provider shall support the Customer’s exit for twelve months.</del></blockquote>
          <figcaption className="mt-5 flex flex-wrap items-center gap-3"><Badge status="could_not_assess" /><span>Those words aren’t in the contract, so the answer was thrown out.</span></figcaption>
        </figure>
      </div>
      <div className="self-center"><h3 className="text-2xl font-bold tracking-tight">Every quote is looked up</h3><p className="mt-3 text-muted">If a quote can’t be found word for word, the model gets one more try. After that, the rule goes to you to check by hand.</p></div>
      <div className="self-center lg:order-4"><h3 className="text-2xl font-bold tracking-tight">Bad scans are pointed out</h3><p className="mt-3 text-muted">Scanned pages are read on your server. Pages that are hard to read are named, because a clause you can’t read looks just like a missing one.</p></div>
      <div className="rounded-lg bg-mist p-6 sm:p-8 lg:order-3">
        <p className="font-semibold">Service-agreement-signed.pdf, 24 pages</p>
        <p className="mt-4 border-l-4 border-[#E0BF00] bg-[#FFF9D6] p-3">The scan is hard to read on page 7, 19. Check these pages by hand.</p>
      </div>
    </div>
  </section>
);
