import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Status } from './api';

export const LABEL: Record<Status, string> = {
  conflicting: 'Conflicts with DORA', missing: 'Missing', partial: 'Partly covered',
  could_not_assess: 'Check by hand', met: 'Covered',
};
const STYLE: Record<Status, string> = {
  conflicting: 'bg-red-100 text-red-900', missing: 'bg-red-100 text-red-900', partial: 'bg-amber-100 text-amber-900',
  could_not_assess: 'bg-slate-200 text-slate-800', met: 'bg-green-100 text-green-900',
};

export const Badge = ({ status }: { status: Status }) =>
  <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${STYLE[status]}`}>{LABEL[status]}</span>;

export const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="rounded border border-seal bg-white p-3 text-sm text-seal">{text}</p> : null;

export const Notice = ({ children }: { children: ReactNode }) =>
  <p className="rounded border border-amber-400 bg-amber-50 p-3 text-sm">{children}</p>;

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

export function YesNo({ name, legend, value, onChange }: { name: string; legend: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {[true, false].map((v) => (
        <label key={String(v)} className="mr-6 inline-flex items-center gap-2">
          <input type="radio" name={name} required checked={value === v} onChange={() => onChange(v)} />{v ? 'Yes' : 'No'}
        </label>
      ))}
    </fieldset>
  );
}
