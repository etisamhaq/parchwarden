import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ContractFull, del, get, patch, post, upload, Workspace } from '../api';
import { Checks } from './RegisterPage';
import { Loading, Notice, Problem, useAction, useLoad, usePage, YesNo } from '../ui';

export function ContractPage({ ws }: { ws: Workspace }) {
  const { id } = useParams();
  const { data: c, error, reload } = useLoad(() => get<ContractFull>(`/contracts/${id}/`), id!);
  const { error: failed, busy, run } = useAction();
  const go = useNavigate();
  const active = c?.reviews.find((r) => r.status === 'queued' || r.status === 'running');
  useEffect(() => {
    if (!active) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [active?.id, reload]); // eslint-disable-line
  usePage(c ? c.vendor : 'Contract');
  if (!c) return error ? <Problem text={error} /> : <Loading />;
  const canEdit = ws.role !== 'viewer';
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); reload(); });
  const remove = () => {
    if (window.confirm('Delete this contract, its text and all its reviews? This cannot be undone.')) {
      void run(async () => { await del(`/contracts/${c.id}/`); go(`/w/${ws.id}`); });
    }
  };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{c.vendor}: {c.title}</h1>
        <p className="mt-1 text-sm text-muted">{c.reference && `Reference ${c.reference}. `}{c.rules} rules apply. Deleted automatically on {c.delete_on}.</p>
      </div>
      <Problem text={failed || error} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 panel">
          <h2 className="text-lg font-bold">Documents</h2>
          {c.documents.length === 0 && <p className="text-sm text-muted">Upload the main contract first, then schedules and amendments in date order.</p>}
          <ol className="space-y-2 text-sm">{c.documents.map((d) => (
            <li key={d.id}>
              <div className="flex justify-between gap-3"><span className="break-all">{d.name}{d.pages && `, ${d.pages} ${d.pages === 1 ? 'page' : 'pages'}`}</span>
                {canEdit && <button className="underline" disabled={busy || !!active} onClick={() => act(() => del(`/documents/${d.id}/`))}>Remove</button>}</div>
              {d.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
            </li>))}</ol>
          {canEdit && <label className="block text-sm font-semibold">Add a PDF, Word or text file
            <input className="mt-2 block w-full text-sm font-normal file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2.5 file:font-semibold file:text-white hover:file:bg-moss" type="file" accept=".pdf,.docx,.txt" disabled={busy || !!active}
              onChange={(e) => { const input = e.target; const f = input.files?.[0]; if (f) void act(() => upload(`/contracts/${c.id}/documents/`, f)).then(() => { input.value = ''; }); }} />
          </label>}
          {busy && <p className="text-sm" role="status">Working. A long scan can take a few minutes to read.</p>}
          <p className="text-xs text-muted">Only the text is kept, encrypted. The file itself is not stored.</p>
        </section>
        <section className="space-y-4 panel">
          <h2 className="text-lg font-bold">Reviews</h2>
          <fieldset disabled={!canEdit || busy || !!active} className="space-y-3">
            <YesNo name="critical" legend="Critical or important function?" value={c.critical} onChange={(critical) => act(() => patch(`/contracts/${c.id}/`, { critical }))} />
            <YesNo name="sub" legend="Subcontracting permitted?" value={c.subcontracting} onChange={(subcontracting) => act(() => patch(`/contracts/${c.id}/`, { subcontracting }))} />
          </fieldset>
          {canEdit && <button className="btn" disabled={busy || !!active || !c.documents.length} onClick={() => act(() => post(`/contracts/${c.id}/reviews/`))}>Start review</button>}
          {active && <div className="text-sm" role="status"><p>{active.status === 'queued' ? 'Waiting for the reviewer to start' : `Reviewing, ${active.progress}% done`}</p><progress className="w-full" max={100} value={active.progress} /></div>}
          <ul className="space-y-2 text-sm">{c.reviews.filter((r) => r !== active).map((r) => (
            <li key={r.id}>{r.status === 'done'
              ? <Link className="underline" to={`/w/${ws.id}/reviews/${r.id}`}>Review from {new Date(r.created_at).toLocaleString()}</Link>
              : <span className="text-redline">{new Date(r.created_at).toLocaleString()}: {r.error}</span>}</li>))}</ul>
        </section>
      </div>
      {c.register && <section className="panel"><h2 className="text-lg font-bold">Register check</h2><Checks checks={c.register} /></section>}
      {ws.role === 'owner' && <button className="text-sm text-redline underline" disabled={busy} onClick={remove}>Delete contract</button>}
    </div>
  );
}
