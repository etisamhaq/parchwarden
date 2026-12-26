import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { signIn } from '../api';
import { CloudNotice, Logo, Problem, SITE, useAction, usePage } from '../ui';

export function SignIn({ isNew = false, cloud, onDone }: { isNew?: boolean; cloud?: string; onDone: () => void }) {
  usePage(isNew ? 'Create account' : 'Sign in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [invite, setInvite] = useState('');
  const { error, busy, run } = useAction();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => signIn(email, password, isNew ? invite.trim() : undefined))) onDone();
  };
  return (
    <div className="flex min-h-dvh flex-col">
      <CloudNotice host={cloud} />
      <div className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
        <aside aria-label="About Parchwarden" className="hidden flex-col justify-between bg-copy p-12 lg:flex">
          {SITE ? <Link to="/" aria-label="Parchwarden home" className="self-start"><Logo /></Link> : <Logo />}
          <p className="max-w-lg font-contract text-[2rem] leading-snug">“The Customer may audit the Provider <span className="stroke stroke-draw stroke-first">once in any twelve-month period</span>, on sixty days’ written notice.”</p>
          <p className="max-w-sm text-lg font-semibold">One line like this can put a contract in conflict with DORA. Parchwarden finds it and shows you where it is.</p>
        </aside>
        <main className="flex items-center justify-center px-5 py-12">
          <div className="w-full max-w-sm">
            <div className="mb-10 lg:hidden"><Link to="/" aria-label="Parchwarden home"><Logo /></Link></div>
            <h1 className="text-4xl font-extrabold tracking-tight">{isNew ? 'Create your account' : 'Sign in'}</h1>
            {isNew && <p className="mt-3 text-muted">You need an invite code from someone in your workspace. {SITE && <>No code? <Link className="link text-ink" to="/contact">Ask for a pilot</Link></>}</p>}
            <form onSubmit={submit} className="mt-8 space-y-5">
              <label className="block text-sm font-semibold">Work email<input className="field mt-1.5 font-normal" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <div>
                <div className="flex justify-between text-sm font-semibold"><label htmlFor="password">Password</label><button type="button" className="underline" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}<span className="sr-only"> characters</span></button></div>
                <input id="password" className="field mt-1.5" type={show ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {isNew && <label className="block text-sm font-semibold">Invite or setup code<input className="field mt-1.5 font-normal" autoComplete="off" value={invite} onChange={(e) => setInvite(e.target.value)} /><span className="mt-1.5 block font-normal text-muted">The first account on a new server uses the setup code, if one was set.</span></label>}
              <Problem text={error} />
              <button className="btn w-full" disabled={busy}>{busy ? 'One moment…' : isNew ? 'Create account' : 'Sign in'}</button>
            </form>
            <p className="mt-6 text-sm">{isNew ? <>Already have an account? <Link className="link" to="/login">Sign in</Link></> : <>Have an invite code? <Link className="link" to="/signup">Create an account</Link></>}</p>
          </div>
        </main>
      </div>
    </div>
  );
}
