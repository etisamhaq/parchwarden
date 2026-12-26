import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Status } from './api';

/** Set for our own website. Customers' installs open straight into the app. */
export const SITE = import.meta.env.VITE_SITE === '1';

export const LABEL: Record<Status, string> = {
  conflicting: 'Conflicts with DORA', missing: 'Missing', partial: 'Partly covered',
  could_not_assess: 'Check by hand', met: 'Covered',
};
export const TONE: Record<Status, string> = {
  conflicting: 'bg-redline text-white', missing: 'bg-[#FADDE2] text-[#8E0E23]', partial: 'bg-marker text-ink',
  could_not_assess: 'bg-[#DCE4F7] text-[#22396F]', met: 'bg-[#CDEBDD] text-[#0B4F39]',
};
// The shape differs as well as the colour, so status never depends on colour alone.
const MARK: Record<Status, string> = {
  conflicting: 'M4 4l8 8M12 4l-8 8', missing: 'M3.5 8h9', partial: 'M8 3v6M8 12v.8',
  could_not_assess: 'M5.5 6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.4M8 12.2v.6', met: 'M3 8.5l3.3 3.3L13 4.8',
};
export const Mark = ({ status, className = 'h-3.5 w-3.5' }: { status: Status; className?: string }) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MARK[status]} /></svg>
);
export const Badge = ({ status }: { status: Status }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 text-xs font-bold leading-none ${TONE[status]}`}><Mark status={status} className="h-3 w-3" />{LABEL[status]}</span>
);

export const Logo = ({ className = '' }: { className?: string }) => (
  <span className={`flex items-center gap-2.5 text-lg leading-none font-extrabold tracking-tight ${className}`}><img src="/favicon.svg" alt="" width="30" height="30" />Parchwarden</span>
);

export const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="rounded-md border-l-4 border-redline bg-[#FDF0F2] p-3 text-sm font-medium text-[#8E0E23]">{text}</p> : null;

export const Notice = ({ children }: { children: ReactNode }) =>
  <p className="rounded-md border-l-4 border-[#E0BF00] bg-[#FFF9D6] p-3 text-sm">{children}</p>;

export const Loading = () => <p role="status" className="py-10 text-muted">Loading…</p>;

export const CloudNotice = ({ host }: { host?: string }) => (host
  ? <p role="note" className="bg-marker px-4 py-2 text-center text-sm font-semibold">Test server: contracts are sent to {host}, an outside AI service. Upload made-up contracts only.</p>
  : null);

/** Set the browser title and description for a page. */
export function usePage(title: string, description?: string) {
  useEffect(() => {
    document.title = title === 'Parchwarden' ? title : `${title} | Parchwarden`;
    if (description) document.querySelector('meta[name=description]')?.setAttribute('content', description);
  }, [title, description]);
}

/** Load data, and reload it on request. Ignores answers that arrive after a newer one was asked for. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);
  useEffect(() => { setData(null); }, [key]);
  useEffect(() => {
    let live = true;
    load().then((d) => { if (live) { setData(d); setError(''); } }, (e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
    // eslint-disable-next-line
  }, [key, turn]);
  return { data, error, reload: useCallback(() => setTurn((t) => t + 1), []) };
}

/** Run an action, showing its error and blocking a second click. */
export function useAction() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await action(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { error, busy, run };
}

/** Yes or No as two large joined buttons, still real radio inputs. */
export function YesNo({ name, legend, value, onChange }: { name: string; legend: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="inline-flex rounded-md bg-[#DCE6E2] p-1 text-ink">
        {[true, false].map((v) => (
          <label key={String(v)} className="cursor-pointer rounded px-5 py-1.5 font-semibold has-[:checked]:bg-ink has-[:checked]:text-white has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
            <input className="sr-only" type="radio" name={name} required checked={value === v} onChange={() => onChange(v)} />{v ? 'Yes' : 'No'}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
