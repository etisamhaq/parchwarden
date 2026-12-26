import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ContractBrief, get, post, Workspace } from './api';
import { Problem, useAction, useLoad, YesNo } from './ui';

function state(c: ContractBrief) {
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
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Contracts</h1>
        {ws.role !== 'viewer' && !adding && <button className="btn" onClick={() => setAdding(true)}>Add contract</button>}
      </div>
      <Problem text={error} />
      {adding && <NewContract ws={ws} onCancel={() => setAdding(false)} />}
      {data?.length === 0 && !adding && <p className="rounded border border-dashed border-edge p-10 text-center text-muted">No contracts yet.</p>}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded border border-edge bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-edge text-muted"><tr>{['Vendor', 'Contract', 'Reference', 'Critical', 'Result'].map((h) => <th key={h} className="p-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{data.map((c) => (
              <tr key={c.id} className="border-b border-edge last:border-0">
                <td className="p-3 font-semibold">{c.vendor}</td>
                <td className="p-3"><Link className="underline" to={`/w/${ws.id}/contracts/${c.id}`}>{c.title}</Link></td>
                <td className="p-3">{c.reference || 'None'}</td><td className="p-3">{c.critical ? 'Yes' : 'No'}</td><td className="p-3">{state(c)}</td>
              </tr>))}</tbody>
          </table>
        </div>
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
    <form className="space-y-4 rounded border border-edge bg-white p-5" onSubmit={(e) => {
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
