import { Link } from 'react-router-dom';
import { ContractBrief, get, Workspace } from '../api';
import { Loading, Problem, useLoad, usePage } from '../ui';
import { Bar, Key } from './Bar';
import { state } from './ContractsPage';

const gapsIn = (c: ContractBrief) => { const n = c.review?.summary?.counts; return n ? n.conflicting + n.missing + n.partial : 0; };
const daysLeft = (c: ContractBrief) => Math.ceil((new Date(c.delete_on).getTime() - Date.now()) / 864e5);

/** What needs doing next, most useful first. */
function tasks(contracts: ContractBrief[]) {
  const list: { id: string; vendor: string; text: string; rank: number }[] = [];
  for (const c of contracts) {
    const add = (rank: number, text: string) => list.push({ id: c.id, vendor: c.vendor, text, rank });
    const r = c.review;
    if (daysLeft(c) <= 30) add(0, `Will be deleted in ${Math.max(0, daysLeft(c))} days. Download the report first.`);
    if (!r) add(3, 'Has no review yet.');
    else if (r.status === 'failed') add(1, 'The last review failed. Open it to see why.');
    else if (r.status === 'done' && r.undecided) add(2, `${r.undecided} ${r.undecided === 1 ? 'finding needs' : 'findings need'} your decision.`);
  }
  return list.sort((a, b) => a.rank - b.rank).slice(0, 8);
}

export function Dashboard({ ws }: { ws: Workspace }) {
  usePage(ws.name);
  const { data, error } = useLoad(() => get<ContractBrief[]>(`/workspaces/${ws.id}/contracts/`), ws.id);
  if (!data) return error ? <Problem text={error} /> : <Loading />;
  const base = `/w/${ws.id}`;
  if (data.length === 0) {
    return (
      <div className="rounded-lg bg-copy p-8 sm:p-12">
        <h1 className="max-w-xl text-4xl font-extrabold tracking-tight">Start with one contract</h1>
        <p className="mt-4 max-w-lg text-lg">Add the vendor, upload the signed contract and its amendments, then start a review.</p>
        {ws.role !== 'viewer' ? <Link to={`${base}/contracts?new`} className="btn mt-7">Add your first contract</Link> : <p className="mt-6 font-semibold">Ask an owner or reviewer to add one.</p>}
      </div>
    );
  }
  const reviewed = data.filter((c) => c.review?.summary);
  const gaps = data.reduce((n, c) => n + gapsIn(c), 0);
  const todo = tasks(data);
  const worst = [...reviewed].sort((a, b) => gapsIn(b) - gapsIn(a)).slice(0, 6);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight">{reviewed.length === 0 ? 'No contract has been reviewed yet' : `${gaps} open ${gaps === 1 ? 'gap' : 'gaps'} across ${reviewed.length} reviewed ${reviewed.length === 1 ? 'contract' : 'contracts'}`}</h1>
        {ws.role !== 'viewer' && <Link to={`${base}/contracts?new`} className="btn">Add contract</Link>}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel sm:p-6">
          <h2 className="text-xl font-bold">Contracts with the most gaps</h2>
          {worst.length === 0 && <p className="mt-3 text-muted">Results appear here after your first review.</p>}
          <ul className="mb-5 mt-2 divide-y divide-edge">{worst.map((c) => (
            <li key={c.id}><Link to={`${base}/contracts/${c.id}`} className="group grid items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[1fr_12rem]"><span><span className="block font-bold group-hover:underline">{c.vendor}</span><span className="text-sm text-muted">{c.title}, {state(c)}</span></span><Bar contract={c} /></Link></li>))}</ul>
          {worst.length > 0 && <Key />}
        </section>
        <section className="panel sm:p-6">
          <h2 className="text-xl font-bold">Next up</h2>
          {todo.length === 0 && <p className="mt-3 text-muted">Nothing is waiting for you.</p>}
          <ul className="mt-2 divide-y divide-edge">{todo.map((t, i) => <li key={i}><Link to={`${base}/contracts/${t.id}`} className="group block py-3.5"><span className="block font-bold group-hover:underline">{t.vendor}</span><span className="text-sm text-muted">{t.text}</span></Link></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
