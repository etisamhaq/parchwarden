import { usePage } from '../ui';
import { Boundary } from './Boundary';
import { Intro, Invite } from './Layout';

const Row = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="grid gap-x-16 gap-y-2 border-t-2 border-ink py-7 lg:grid-cols-[1fr_2fr]"><h2 className="text-2xl font-extrabold tracking-tight">{title}</h2><div className="max-w-2xl space-y-3 text-lg text-muted">{children}</div></div>;

export default function Security() {
  usePage('Security', 'Where contract text goes, what is encrypted, what isn’t, and what Parchwarden hasn’t done yet.');
  return (
    <>
      <Intro title="Know exactly where a contract goes">Contracts hold prices, suppliers and weak spots. This page says what happens to them in the standard install, including the parts that aren’t finished.</Intro>
      <section className="on-ink bg-ink text-white"><div className="wrap py-14 md:py-20"><Boundary /></div></section>
      <div className="wrap py-16 md:py-24">
        <Row title="One model, and it’s yours"><p>You run the AI model yourself, and Parchwarden only talks to that one. It refuses addresses on the public internet unless you name them as trusted.</p><p>The Docker install puts everything that touches a contract on a network with no route out. We test that on every change.</p></Row>
        <Row title="Encrypted in the database"><p>Contract text, findings, decisions and register entries.</p></Row>
        <Row title="Not encrypted in the database"><p>Vendor names, contract titles, references, file names, workspace names and user emails. Use disk encryption on the server to cover these.</p></Row>
        <Row title="Access"><p>Every request is checked against the workspace. People outside it can’t even tell that it exists. New accounts need an invite, and sign-in attempts are limited.</p><p>Single sign-on isn’t available yet.</p></Row>
        <Row title="This website is a demo"><p>The version you can sign in to here is for trying the product with made-up contracts. It runs on Railway and Vercel, and may use an outside AI service. When it does, a yellow bar says so on every signed-in page.</p></Row>
        <Row title="What we don’t have yet"><p>No independent security audit or certificate, and no lawyer’s approval of the rules. If you need either before a pilot, tell us, so we can plan it with you.</p></Row>
        <Row title="The contact form"><p>We store your name, email, company and message, encrypted, so we can reply. Messages are deleted after 180 days.</p></Row>
      </div>
      <Invite title="Have a security question?" text="Send us your questionnaire or your worries. We’ll answer what we can and say plainly what we don’t have yet." action="Ask us" />
    </>
  );
}
