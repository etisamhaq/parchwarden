import { Link } from 'react-router-dom';
import { usePage } from '../ui';
import { Intro, Invite } from './Layout';

export default function About() {
  usePage('About', 'Why Parchwarden exists, who it is for and what it still has to prove.');
  return (
    <>
      <Intro title="Small firms got the same rules as big banks">DORA applies to a payment firm of thirty people as well as a bank of thirty thousand. The bank has a contracts team. The payment firm often has one compliance officer and a shared drive.</Intro>
      <section className="on-ink bg-ink text-white">
        <div className="wrap grid gap-10 py-16 md:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <h2 className="text-title font-extrabold">Reading is the slow part</h2>
          <div className="max-w-2xl space-y-5 text-lead text-white/90"><p>Someone has to open every ICT contract, find what Article 30 asks for and write down what isn’t there. Then do it again when an amendment arrives.</p><p>AI can do much of that reading. But most AI tools want you to upload your contracts to someone else’s cloud, and they sound just as sure when they’re wrong.</p><p>Parchwarden is our answer to both. It runs where your contracts already are, and it shows its evidence or says it has none.</p></div>
        </div>
      </section>
      <section className="wrap grid gap-12 py-20 md:py-28 lg:grid-cols-2 lg:gap-20">
        <div><h2 className="text-title font-extrabold">Who it’s for</h2><p className="mt-5 text-lead text-muted">Payment and e-money firms in the EU, and the consultants who help them. If you keep a register of ICT vendors and wonder what the contracts behind it really say, it’s for you.</p></div>
        <div><h2 className="text-title font-extrabold">What we still have to prove</h2><p className="mt-5 text-lead text-muted">The software is built and tested. We haven’t yet measured its accuracy on contracts labelled by a lawyer, and a lawyer hasn’t approved the rules. Until both are done, treat results as a first pass. <Link to="/security" className="link text-ink">See what else is missing</Link></p></div>
      </section>
      <Invite title="Help us get it right" text="We’re looking for a few firms and consultants to run early pilots and tell us what’s wrong with it." />
    </>
  );
}
