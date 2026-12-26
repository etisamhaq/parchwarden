import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { download, Finding, get, post, Review, Status, Workspace } from '../api';
import { Badge, LABEL, Loading, Notice, Problem, useAction, useLoad, usePage } from '../ui';

const STATUS_ORDER = Object.keys(LABEL) as Status[];
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];
// Sorted by the model's answer, so a finding does not jump away when confirmed.
const rank = (f: Finding) => STATUS_ORDER.indexOf(f.result.status) * 10 + SEVERITY_ORDER.indexOf(f.result.severity);

const FILTERS: [string, (f: Finding) => boolean][] = [
  ['All', () => true],
  ['Gaps', (f) => ['conflicting', 'missing', 'partial'].includes(f.final.status)],
  ['Check by hand', (f) => f.final.status === 'could_not_assess'],
  ['Not confirmed', (f) => !f.decision],
];

export function ReviewPage({ ws }: { ws: Workspace }) {
  const { id } = useParams();
  const { data: r, error, reload } = useLoad(() => get<Review>(`/reviews/${id}/`), id!);
  const [shown, setShown] = useState<Finding | null>(null);
  const [filter, setFilter] = useState('All');
  const report = useAction();
  usePage('Review');
  if (!r) return error ? <Problem text={error} /> : <Loading />;
  if (!r.summary) return <p>This review has no results. <Link className="underline" to={`/w/${ws.id}/contracts/${r.contract}`}>Back to the contract</Link></p>;
  const n = r.summary.counts;
  const gaps = n.missing + n.conflicting + n.partial;
  const list = r.findings.filter(FILTERS.find(([name]) => name === filter)![1]).sort((a, b) => rank(a) - rank(b));
  const confirmed = r.findings.filter((f) => f.decision).length;
  return (
    <div className="space-y-4">
      <Link className="text-sm underline" to={`/w/${ws.id}/contracts/${r.contract}`}>Back to the contract</Link>
      {r.rulepack.legal_review.status !== 'approved' && <Notice>Draft rules: a lawyer has not approved this rule pack or its wording yet. Do not rely on these results.</Notice>}
      {r.outdated && <Notice>The contract or its settings changed after this review. Run a new review.</Notice>}
      <div className="flex flex-wrap items-center gap-4 panel">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{gaps} {gaps === 1 ? 'gap' : 'gaps'} in {r.summary.total_rules} rules</h1>
          {n.could_not_assess > 0 && <p className="text-sm font-semibold text-redline">Incomplete: {n.could_not_assess} to check by hand.</p>}
          <p className="mt-1 text-xs text-muted">{confirmed} of {r.findings.length} confirmed by a person. {r.rulepack.name}, version {r.rulepack.version}. Model: {r.model}</p>
        </div>
        <button className="btn ml-auto" disabled={report.busy} onClick={() => report.run(() => download(`/reviews/${r.id}/report/`, 'dora-contract-review.docx'))}>Download Word report</button>
      </div>
      <Problem text={report.error || error} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div role="group" aria-label="Show findings" className="flex flex-wrap gap-2">
            {FILTERS.map(([name, keep]) => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)} className={`rounded-md px-3 py-2 text-sm font-semibold ${filter === name ? 'bg-ink text-white' : 'bg-white ring-1 ring-inset ring-edge hover:ring-ink'}`}>{name} <span className="tabular-nums">{r.findings.filter(keep).length}</span></button>)}
          </div>
          {list.length === 0 && <p role="status" className="py-6 text-muted">No findings here.</p>}
          {list.map((f) =>
          <Card key={f.id} finding={f} canEdit={ws.role !== 'viewer'} active={shown?.id === f.id} onShow={() => setShown(f)} onSaved={reload} />)}</div>
        <Source finding={shown} onClose={() => setShown(null)} />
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
    <article className={`rounded-lg border bg-white p-4 text-sm ${active ? 'border-ink ring-1 ring-ink' : 'border-edge'}`}>
      <div className="flex flex-wrap items-center gap-2"><Badge status={a.status} /><h2 className="text-base font-bold">{a.title}</h2><span className="ml-auto text-xs text-muted">{a.reference}, {a.severity}</span></div>
      {a.quote && <><blockquote className="mt-3 border-l-4 border-edge pl-3 font-contract text-base">{a.quote}</blockquote>
        <button className="mt-1 text-xs underline disabled:no-underline" disabled={!f.document} onClick={onShow}>{[a.document_name, a.location].filter(Boolean).join(', ')}</button></>}
      {a.status !== 'met' && a.gap && <p className="mt-3"><strong>Gap:</strong> {a.gap}</p>}
      {a.status !== 'met' && a.fix && <p className="mt-1"><strong>Suggested change:</strong> {a.fix}</p>}
      {!f.decision && a.note && <p className="mt-3">{a.note}</p>}
      <p className="mt-2 text-xs text-muted">Rule: {a.requirement}</p>
      {['missing', 'partial', 'conflicting'].includes(a.status) && f.clause && <details className="mt-2"><summary className="cursor-pointer">Draft wording</summary><p className="mt-1 rounded bg-mist p-3 font-contract text-base">{f.clause}</p></details>}
      {a.comment && <p className="mt-2"><strong>Comment:</strong> {a.comment}</p>}
      {f.decision && <p className="mt-2 text-xs text-[#0B5C42]">Confirmed by {f.decided_by ?? 'a former user'}{f.result.status !== a.status && `. The model said: ${LABEL[f.result.status]}`}</p>}
      <div className="mt-3 space-y-3"><Problem text={error} />
        {canEdit && !editing && <div className="flex gap-4">
          {!f.decision && a.status !== 'could_not_assess' && <button className="btn px-4 py-2 text-sm" disabled={busy} onClick={() => save({ status: a.status, gap: a.gap, fix: a.fix })}>Accept</button>}
          <button className="btn-line px-4 py-2 text-sm" onClick={() => { setForm(start()); setEditing(true); }}>{a.status === 'could_not_assess' ? 'Record your answer' : 'Change'}</button></div>}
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

function Source({ finding, onClose }: { finding: Finding | null; onClose: () => void }) {
  const key = finding?.document ?? '';
  const { data, error } = useLoad(() => (key ? get<{ name: string; text: string }>(`/documents/${key}/`) : Promise.resolve(null)), key);
  const mark = useRef<HTMLElement>(null);
  const start = finding?.result.quote_start ?? 0;
  const end = finding?.result.quote_end ?? 0;
  const box = useRef<HTMLDivElement>(null);
  // Scroll the contract only, so the page stays where the reader left it.
  useEffect(() => {
    if (!box.current || !mark.current) return;
    const gap = mark.current.getBoundingClientRect().top - box.current.getBoundingClientRect().top;
    box.current.scrollTop += gap - box.current.clientHeight / 3;
  }, [data, finding?.id]);
  // Offsets from the server count characters, but JavaScript strings count UTF-16 units.
  const chars = data ? Array.from(data.text) : [];
  return (
    <aside aria-label="Contract text" className={`${finding ? '' : 'hidden lg:block'} fixed inset-x-0 bottom-0 z-30 border-t-4 border-ink bg-white shadow-[0_-16px_40px_-12px_#0E352E66] lg:sticky lg:top-4 lg:self-start lg:rounded-lg lg:border lg:border-edge lg:shadow-none`}>
      <div className="flex items-center justify-between gap-3 border-b border-edge px-4 py-3"><h2 className="break-all text-sm font-semibold">{data?.name ?? 'Contract text'}</h2><button type="button" className="px-1 text-sm font-semibold underline lg:hidden" onClick={onClose}>Close</button></div>
      <Problem text={error} />
      {data
        ? <div ref={box} tabIndex={0} role="region" aria-label="Contract text with the quote highlighted" className="max-h-[45dvh] overflow-y-auto lg:max-h-[70vh] whitespace-pre-wrap p-4 font-contract text-base leading-7">{chars.slice(0, start).join('')}<mark ref={mark} className="bg-marker">{chars.slice(start, end).join('')}</mark>{chars.slice(end).join('')}</div>
        : <p className="p-6 text-sm text-muted">Select the location under a quote to see it in the contract.</p>}
    </aside>
  );
}
