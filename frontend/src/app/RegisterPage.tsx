import { Link } from 'react-router-dom';
import { Check, get, RegisterView, upload, Workspace } from '../api';
import { Loading, Problem, useAction, useLoad, usePage } from '../ui';

export const Checks = ({ checks }: { checks: Check[] }) => (
  <ul className="mt-2 space-y-1 text-sm">{checks.map((c) => (
    <li key={c.field + c.value}><span className={c.found ? 'text-[#0B5C42]' : 'font-semibold text-redline'}>{c.found ? 'Found' : 'Not found'}</span> {c.field}: {c.value}</li>))}</ul>
);

export function RegisterPage({ ws }: { ws: Workspace }) {
  const { data, error, reload } = useLoad(() => get<RegisterView>(`/workspaces/${ws.id}/register/`), ws.id);
  const { error: failed, busy, run } = useAction();
  usePage('Register');
  if (!data) return error ? <Problem text={error} /> : <Loading />;
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`${data.columns.join(',')}\n`)}`;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-extrabold tracking-tight">DORA register</h1>
      <p className="max-w-2xl text-sm text-muted">Checks whether the details in your register appear in the signed contracts. “Not found” means someone should look. It does not prove that the register is wrong.</p>
      {ws.role !== 'viewer' && <div className="space-y-2 panel text-sm">
        <label className="block font-semibold">Import the register as CSV
          <input className="mt-2 block w-full font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2.5 file:font-semibold file:text-white hover:file:bg-moss" type="file" accept=".csv" disabled={busy} onChange={(e) => { const input = e.target; const f = input.files?.[0]; if (f) void run(async () => { await upload(`/workspaces/${ws.id}/register/`, f); reload(); }).then(() => { input.value = ''; }); }} />
        </label>
        <p className="text-muted">This replaces the current register. Separate several subcontractors or locations with |. <a className="underline" href={template} download="register-template.csv">Download the template</a></p>
      </div>}
      <Problem text={failed || error} />
      {data.rows.length === 0 && <p className="rounded-lg border-2 border-dashed border-edge p-10 text-center text-muted">No register imported yet.</p>}
      {data.not_in_register.length > 0 && <section className="panel text-sm">
        <h2 className="text-lg font-bold">Contracts missing from the register</h2>
        <ul className="mt-2 space-y-1">{data.not_in_register.map((c) => <li key={c.id}><Link className="underline" to={`/w/${ws.id}/contracts/${c.id}`}>{c.vendor}: {c.title}</Link></li>)}</ul>
      </section>}
      {data.rows.map((r) => (
        <section key={r.reference} className="panel text-sm">
          <h2 className="font-semibold">{r.contract ? <Link className="underline" to={`/w/${ws.id}/contracts/${r.contract}`}>{r.reference}</Link> : r.reference}, {r.provider}</h2>
          {r.checks ? <Checks checks={r.checks} /> : <p className="mt-1 text-muted">{r.contract ? 'No documents uploaded for this contract.' : 'No contract with this reference.'}</p>}
        </section>))}
    </div>
  );
}
