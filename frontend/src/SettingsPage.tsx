import { useState } from 'react';
import { del, get, patch, post, Role, Workspace } from './api';
import { Problem, useAction, useLoad } from './ui';

interface Member { id: string; email: string; role: Role }
interface LogRow { at: string; actor: string; action: string; detail: Record<string, unknown> }

export function SettingsPage({ ws, onChange }: { ws: Workspace; onChange: () => void }) {
  const owner = ws.role === 'owner';
  const members = useLoad(() => get<Member[]>(`/workspaces/${ws.id}/members/`), ws.id);
  const log = useLoad(() => (owner ? get<LogRow[]>(`/workspaces/${ws.id}/events/`) : Promise.resolve([])), ws.id);
  const [days, setDays] = useState(String(ws.retention_days));
  const [role, setRole] = useState<Role>('reviewer');
  const [code, setCode] = useState('');
  const { error, busy, run } = useAction();
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); members.reload(); log.reload(); });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Settings</h1>
      <Problem text={error || members.error || log.error} />
      <section className="space-y-3 rounded border border-edge bg-white p-5 text-sm">
        <h2 className="font-display text-lg font-bold">People</h2>
        <ul className="space-y-1">{members.data?.map((m) => (
          <li key={m.id} className="flex gap-3"><span className="break-all">{m.email}</span><span className="text-muted">{m.role}</span>
            {owner && <button className="ml-auto underline" disabled={busy} onClick={() => { if (window.confirm(`Remove ${m.email}?`)) void act(() => del(`/members/${m.id}/`)); }}>Remove</button>}</li>))}</ul>
        {owner && <div className="flex flex-wrap items-end gap-3">
          <label className="font-semibold">Role<select className="field mt-1 font-normal" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="reviewer">Reviewer</option><option value="viewer">Viewer</option><option value="owner">Owner</option></select></label>
          <button className="btn" disabled={busy} onClick={() => act(async () => setCode((await post<{ code: string }>(`/workspaces/${ws.id}/members/`, { role })).code))}>Create invite code</button>
        </div>}
        {code && <p>Send this code to the person: <code className="break-all rounded bg-parch px-2 py-1">{code}</code>. It works once, for 7 days, and is not shown again.</p>}
      </section>
      {owner && <form className="space-y-3 rounded border border-edge bg-white p-5 text-sm" onSubmit={(e) => { e.preventDefault(); void act(async () => { await patch(`/workspaces/${ws.id}/`, { retention_days: Number(days) }); onChange(); }); }}>
        <h2 className="font-display text-lg font-bold">Automatic deletion</h2>
        <label className="block font-semibold">Delete new contracts after this many days<input className="field mt-1 max-w-xs font-normal" type="number" min={1} max={3650} required value={days} onChange={(e) => setDays(e.target.value)} /></label>
        <button className="btn" disabled={busy}>Save</button>
      </form>}
      {owner && <section className="rounded border border-edge bg-white p-5 text-sm">
        <h2 className="font-display text-lg font-bold">Activity</h2>
        <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto">{log.data?.map((e, i) => (
          <li key={i}><span className="text-muted">{new Date(e.at).toLocaleString()}</span> {e.actor}: {e.action.replace('.', ' ')}{e.detail.rule ? ` (${e.detail.rule}, ${e.detail.status})` : ''}</li>))}</ul>
      </section>}
    </div>
  );
}
