import { FormEvent, useState } from 'react';
import { signIn } from './api';
import { Problem, useAction } from './ui';

export function SignIn({ cloud, onDone }: { cloud: boolean; onDone: () => void }) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState('');
  const { error, busy, run } = useAction();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => signIn(email, password, isNew ? invite.trim() : undefined))) onDone();
  };
  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-3xl font-bold">Check vendor contracts against DORA</h1>
      {!cloud && <p className="mt-2 text-muted">Contracts are read by a model on your own servers.</p>}
      <form onSubmit={submit} className="mt-6 space-y-4 rounded border border-edge bg-white p-6">
        <label className="block text-sm font-semibold">Work email
          <input className="field mt-1 font-normal" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">Password
          <input className="field mt-1 font-normal" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {isNew && <label className="block text-sm font-semibold">Invite or setup code
          <input className="field mt-1 font-normal" value={invite} onChange={(e) => setInvite(e.target.value)} />
          <span className="mt-1 block text-xs font-normal text-muted">The first account on a new server uses the setup code, if one was set.</span>
        </label>}
        <Problem text={error} />
        <button className="btn w-full" disabled={busy}>{isNew ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="w-full text-sm underline" onClick={() => setIsNew(!isNew)}>{isNew ? 'I already have an account' : 'Create an account'}</button>
      </form>
    </div>
  );
}
