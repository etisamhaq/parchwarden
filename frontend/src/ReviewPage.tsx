import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { download, Finding, get, post, Review, Status, Workspace } from './api';
import { Badge, LABEL, Notice, Problem, useAction, useLoad } from './ui';

const STATUS_ORDER = Object.keys(LABEL) as Status[];
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];
// Sorted by the model's answer, so a finding does not jump away when confirmed.
const rank = (f: Finding) => STATUS_ORDER.indexOf(f.result.status) * 10 + SEVERITY_ORDER.indexOf(f.result.severity);

export function ReviewPage({ ws }: { ws: Workspace }) {
  const { id } = useParams();
  const { data: r, error, reload } = useLoad(() => get<Review>(`/reviews/${id}/`), id!);
  const [shown, setShown] = useState<Finding | null>(null);
  const report = useAction();
  if (!r) return <Problem text={error} />;
  if (!r.summary) return <p>This review has no results. <Link className="underline" to={`/w/${ws.id}/contracts/${r.contract}`}>Back to the contract</Link></p>;
  const n = r.summary.counts;
  const gaps = n.missing + n.conflicting + n.partial;
  const confirmed = r.findings.filter((f) => f.decision).length;
  return (
    <div className="space-y-4">
      <Link className="text-sm underline" to={`/w/${ws.id}/contracts/${r.contract}`}>Back to the contract</Link>
      {r.rulepack.legal_review.status !== 'approved' && <Notice>Draft rules: a lawyer has not approved this rule pack or its wording yet. Do not rely on these results.</Notice>}
      {r.outdated && <Notice>The contract or its settings changed after this review. Run a new review.</Notice>}
      <div className="flex flex-wrap items-center gap-4 rounded border border-edge bg-white p-5">
        <div>
          <h1 className="font-display text-2xl font-bold">{gaps} {gaps === 1 ? 'gap' : 'gaps'} in {r.summary.total_rules} rules</h1>
          {n.could_not_assess > 0 && <p className="text-sm font-semibold text-seal">Incomplete: {n.could_not_assess} to check by hand.</p>}
          <p className="mt-1 text-xs text-muted">{confirmed} of {r.findings.length} confirmed by a person. {r.rulepack.name}, version {r.rulepack.version}. Model: {r.model}</p>
        </div>
        <button className="btn ml-auto" disabled={report.busy} onClick={() => report.run(() => download(`/reviews/${r.id}/report/`, 'dora-contract-review.docx'))}>Download Word report</button>
      </div>
      <Problem text={report.error || error} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">{[...r.findings].sort((a, b) => rank(a) - rank(b)).map((f) =>
          <Card key={f.id} finding={f} canEdit={ws.role !== 'viewer'} active={shown?.id === f.id} onShow={() => setShown(f)} onSaved={reload} />)}</div>
        <Source finding={shown} />
      </div>
    </div>
  );
}

function Card({ finding: f, canEdit, active, onShow, onSaved }: { finding: Finding; canEdit: boolean; active: boolean; onShow: () => void; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const a = f.final;
  const start = () => ({ status: a.status === 'could_not_assess' ? '' : a.status, gap: a.gap, fix: a.fix, comment: a.comment ?? '' });
  const [form, setForm] = useState(start);
  const { error, busy, run } = useAction();
  const save = (body: object) => run(async () => { await post(`/findings/${f.id}/decision/`, body); setEditing(false); onSaved(); });
  return (
    <article className={`rounded border bg-white p-4 text-sm ${active ? 'border-ink' : 'border-edge'}`}>
      <div className="flex flex-wrap items-center gap-2"><Badge status={a.status} /><h2 className="font-semibold">{a.title}</h2><span className="ml-auto text-xs text-muted">{a.reference}, {a.severity}</span></div>
      {a.quote && <><blockquote className="mt-3 border-l-4 border-edge pl-3 font-display">{a.quote}</blockquote>
        <button className="mt-1 text-xs underline disabled:no-underline" disabled={!f.document} onClick={onShow}>{[a.document_name, a.location].filter(Boolean).join(', ')}</button></>}
      {a.status !== 'met' && a.gap && <p className="mt-3"><strong>Gap:</strong> {a.gap}</p>}
      {a.status !== 'met' && a.fix && <p className="mt-1"><strong>Suggested change:</strong> {a.fix}</p>}
      {!f.decision && a.note && <p className="mt-3">{a.note}</p>}
      <p className="mt-2 text-xs text-muted">Rule: {a.requirement}</p>
      {['missing', 'partial', 'conflicting'].includes(a.status) && f.clause && <details className="mt-2"><summary className="cursor-pointer">Draft wording</summary><p className="mt-1 rounded bg-parch p-3 font-display">{f.clause}</p></details>}
      {a.comment && <p className="mt-2"><strong>Comment:</strong> {a.comment}</p>}
      {f.decision && <p className="mt-2 text-xs text-green-800">Confirmed by {f.decided_by ?? 'a former user'}{f.result.status !== a.status && `. The model said: ${LABEL[f.result.status]}`}</p>}
      <div className="mt-3 space-y-3"><Problem text={error} />
        {canEdit && !editing && <div className="flex gap-4">
          {!f.decision && a.status !== 'could_not_assess' && <button className="font-semibold underline" disabled={busy} onClick={() => save({ status: a.status, gap: a.gap, fix: a.fix })}>Accept</button>}
          <button className="underline" onClick={() => { setForm(start()); setEditing(true); }}>{a.status === 'could_not_assess' ? 'Record your answer' : 'Change'}</button></div>}
        {editing && <form className="space-y-3 border-t border-edge pt-3" onSubmit={(e) => { e.preventDefault(); void save(form); }}>
          <label className="block font-semibold">Result<select className="field mt-1 font-normal" required value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Status })}>
            <option value="" disabled>Choose</option>{STATUS_ORDER.filter((s) => s !== 'could_not_assess').map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select></label>
          {(['gap', 'fix', 'comment'] as const).map((k) => <label key={k} className="block font-semibold">{{ gap: 'Gap', fix: 'Suggested change', comment: 'Comment' }[k]}
            <textarea className="field mt-1 font-normal" rows={2} required={k === 'comment' && form.status !== f.result.status} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}
          <div className="flex gap-3"><button className="btn" disabled={busy}>Save</button><button type="button" className="underline" onClick={() => setEditing(false)}>Cancel</button></div>
        </form>}
      </div>
    </article>
  );
}

function Source({ finding }: { finding: Finding | null }) {
  const key = finding?.document ?? '';
  const { data, error } = useLoad(() => (key ? get<{ name: string; text: string }>(`/documents/${key}/`) : Promise.resolve(null)), key);
  const mark = useRef<HTMLElement>(null);
  const start = finding?.result.quote_start ?? 0;
  const end = finding?.result.quote_end ?? 0;
  useEffect(() => { mark.current?.scrollIntoView({ block: 'center' }); }, [data, finding?.id]);
  // Offsets from the server count characters, but JavaScript strings count UTF-16 units.
  const chars = data ? Array.from(data.text) : [];
  return (
    <aside className="rounded border border-edge bg-white lg:sticky lg:top-4 lg:self-start">
      <h2 className="border-b border-edge p-3 text-sm font-semibold">{data?.name ?? 'Contract text'}</h2>
      <Problem text={error} />
      {data
        ? <div className="max-h-[70vh] overflow-y-auto whitespace-pre-wrap p-4 font-display text-sm leading-6">{chars.slice(0, start).join('')}<mark ref={mark} className="bg-amber-200">{chars.slice(start, end).join('')}</mark>{chars.slice(end).join('')}</div>
        : <p className="p-6 text-sm text-muted">Select the location under a quote to see it in the contract.</p>}
    </aside>
  );
}
