import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { post } from '../api';
import { Problem, useAction, usePage } from '../ui';

export default function Contact() {
  usePage('Contact', 'Ask for a Parchwarden pilot or send us a question.');
  const { state } = useLocation();
  const [form, setForm] = useState({ name: '', email: '', company: '', message: (state as { message?: string } | null)?.message ?? '', website: '' });
  const [sent, setSent] = useState(false);
  const { error, busy, run } = useAction();
  const done = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (sent) done.current?.focus(); }, [sent]);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <div className="bg-copy">
      <div className="wrap grid gap-12 py-14 md:py-24 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div><h1 className="text-hero font-extrabold">Tell us about your contracts</h1><p className="mt-6 max-w-lg text-lead">Say roughly how many ICT vendor contracts you have and what you need by when. Please don’t paste contract text here.</p></div>
        <div className="bg-white p-6 sm:p-9">
          {sent ? (
            <div className="py-10"><h2 ref={done} tabIndex={-1} className="text-title font-extrabold outline-none">Message sent</h2><p className="mt-4 text-lead text-muted">We’ll reply to {form.email}. In the meantime, you can read <Link className="link text-ink" to="/rules">the rules we check</Link>.</p></div>
          ) : (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void run(() => post('/contact/', form)).then((ok) => { if (ok) setSent(true); }); }}>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="font-semibold">Name<input className="field mt-1.5 font-normal" required maxLength={120} autoComplete="name" value={form.name} onChange={set('name')} /></label>
                <label className="font-semibold">Company (optional)<input className="field mt-1.5 font-normal" maxLength={160} autoComplete="organization" value={form.company} onChange={set('company')} /></label>
              </div>
              <label className="block font-semibold">Work email<input className="field mt-1.5 font-normal" type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></label>
              <label className="block font-semibold">Message<textarea className="field mt-1.5 font-normal" rows={6} required maxLength={4000} value={form.message} onChange={set('message')} /></label>
              <div className="absolute -left-[9999px]" aria-hidden="true"><label>Leave this empty<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label></div>
              <Problem text={error} />
              <button className="btn w-full sm:w-auto" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
              <p className="text-sm text-muted">We store this so we can reply, and delete it after 180 days. <Link className="underline" to="/security">How we handle data</Link></p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
