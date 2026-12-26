import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ContractBrief, get, post, Workspace } from '../api';
import { Bar } from './Bar';
import { Loading, Problem, useAction, useLoad, usePage, YesNo } from '../ui';

export function state(c: ContractBrief) {
  const r = c.review;
  if (!r) return 'Not reviewed';
  if (r.status === 'failed') return 'Review failed';
  if (r.status !== 'done' || !r.summary) return 'Review running';
  const n = r.summary.counts;
  const gaps = n.missing + n.conflicting + n.partial;
  return `${gaps} ${gaps === 1 ? 'gap' : 'gaps'}${r.undecided ? `, ${r.undecided} to confirm` : ', all confirmed'}`;
}

export function ContractsPage({ ws }: { ws: Workspace }) {
  const { data, error } = useLoad(() => get<ContractBrief[]>(`/workspaces/${ws.id}/contracts/`), ws.id);
  const [params] = useSearchParams();
  const [adding, setAdding] = useState(params.has('new'));
  const [query, setQuery] = useState('');
  usePage('Contracts');
  const shown = data?.filter((c) => `${c.vendor} ${c.title} ${c.reference}`.toLowerCase().includes(query.toLowerCase().trim()));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight">Contracts</h1>
        {ws.role !== 'viewer' && !adding && <button className="btn" onClick={() => setAdding(true)}>Add contract</button>}
      </div>
      <Problem text={error} />
      {adding && <NewContract ws={ws} onCancel={() => setAdding(false)} />}
      {!data && !error && <Loading />}
      {data && data.length > 5 && <label className="block max-w-sm text-sm font-semibold">Find a contract<input type="search" className="field mt-1 font-normal" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      {data?.length === 0 && !adding && <p className="rounded-lg border-2 border-dashed border-edge p-10 text-center text-muted">No contracts yet. Add one to upload its documents and start a review.</p>}
      {shown && data!.length > 0 && (
        <ul className="divide-y divide-edge overflow-hidden rounded-lg border border-edge bg-white">
          {shown.map((c) => (
            <li key={c.id}>
              <Link to={`/w/${ws.id}/contracts/${c.id}`} className="grid gap-x-6 gap-y-2 p-4 hover:bg-mist sm:grid-cols-[1fr_auto] lg:grid-cols-[1.4fr_1fr_13rem] lg:items-center">
                <span><span className="block font-bold">{c.vendor}</span><span className="text-sm text-muted">{c.title}{c.reference && `, ${c.reference}`}</span></span>
                <span className="text-sm sm:text-right lg:text-left">{state(c)}{c.critical && <span className="block text-muted">Critical function</span>}</span>
                <Bar contract={c} />
              </Link>
            </li>
          ))}
          {shown.length === 0 && <li className="p-6 text-muted">No contract matches “{query}”.</li>}
        </ul>
      )}
    </div>
  );
}

function NewContract({ ws, onCancel }: { ws: Workspace; onCancel: () => void }) {
  const [form, setForm] = useState({ vendor: '', title: '', reference: '' });
  const [critical, setCritical] = useState<boolean | null>(null);
  const [subcontracting, setSubcontracting] = useState<boolean | null>(null);
  const { error, busy, run } = useAction();
  const go = useNavigate();
  const field = (key: keyof typeof form, label: string, required = true) => (
    <label className="block text-sm font-semibold">{label}<input className="field mt-1 font-normal" required={required} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
  );
  return (
    <form className="space-y-4 panel" onSubmit={(e) => {
      e.preventDefault();
      void run(async () => {
        const c = await post<ContractBrief>(`/workspaces/${ws.id}/contracts/`, { ...form, critical, subcontracting });
        go(`/w/${ws.id}/contracts/${c.id}`);
      });
    }}>
      <div className="grid gap-4 md:grid-cols-3">{field('vendor', 'Vendor')}{field('title', 'Contract title')}{field('reference', 'Register reference (optional)', false)}</div>
      <YesNo name="critical" legend="Does the service support a critical or important function?" value={critical} onChange={setCritical} />
      <YesNo name="sub" legend="May the vendor subcontract the service?" value={subcontracting} onChange={setSubcontracting} />
      <Problem text={error} />
      <div className="flex gap-3"><button className="btn" disabled={busy}>Save</button><button type="button" className="text-sm underline" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
