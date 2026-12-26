import { useState } from 'react';
import { changePassword } from '../api';
import { Problem, useAction, usePage } from '../ui';

export function Account({ email }: { email: string }) {
  usePage('Account');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saved, setSaved] = useState(false);
  const { error, busy, run } = useAction();
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Account</h1>
      <p>Signed in as <strong className="break-all">{email}</strong></p>
      <form className="panel space-y-4 text-sm sm:p-6" onSubmit={(e) => { e.preventDefault(); setSaved(false); void run(() => changePassword(current, next)).then((ok) => { if (ok) { setSaved(true); setCurrent(''); setNext(''); } }); }}>
        <h2 className="text-lg font-bold">Change password</h2>
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <label className="block font-semibold">Current password<input className="field mt-1.5 font-normal" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
        <label className="block font-semibold">New password<input className="field mt-1.5 font-normal" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} /></label>
        <Problem text={error} />
        {saved && <p role="status" className="font-semibold text-[#0B5C42]">Password changed. Other devices have been signed out.</p>}
        <button className="btn" disabled={busy}>Change password</button>
      </form>
    </div>
  );
}
