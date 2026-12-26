import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { get, post, signOut, whenSignedOut, Workspace } from './api';
import { ContractPage } from './ContractPage';
import { ContractsPage } from './ContractsPage';
import './index.css';
import { RegisterPage } from './RegisterPage';
import { ReviewPage } from './ReviewPage';
import { SettingsPage } from './SettingsPage';
import { SignIn } from './SignIn';
import { Problem, useAction, useLoad } from './ui';

function App() {
  const [signedIn, setSignedIn] = useState(false);
  const server = useLoad(() => get<{ cloud_test_host: string }>('/server/'), 'server');
  const cloud = server.data?.cloud_test_host;
  useEffect(() => whenSignedOut(() => setSignedIn(false)), []);
  return (
    <>
      <header className="border-b border-edge bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-3"><img src="/favicon.svg" alt="" className="h-8 w-8" /><span className="font-display text-xl font-bold">Parchwarden</span></Link>
          {signedIn && <button className="ml-auto text-sm underline" onClick={signOut}>Sign out</button>}
        </div>
      </header>
      {cloud && <p role="note" className="border-b border-amber-400 bg-amber-100 px-4 py-2 text-center text-sm font-semibold">Test server: contracts are sent to {cloud}, an outside AI service. Upload made-up contracts only.</p>}
      <main className="mx-auto max-w-6xl px-4 py-8">
        {signedIn ? <Pages /> : <SignIn cloud={cloud !== ''} onDone={() => setSignedIn(true)} />}
      </main>
    </>
  );
}

function Pages() {
  const { data, error, reload } = useLoad(() => get<Workspace[]>('/workspaces/'), 'workspaces');
  if (error) return <Problem text={error} />;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <Routes>
      <Route path="/" element={data.length === 1 ? <Navigate to={`/w/${data[0].id}`} replace /> : <Home workspaces={data} reload={reload} />} />
      <Route path="/workspaces" element={<Home workspaces={data} reload={reload} />} />
      <Route path="/w/:ws/*" element={<InWorkspace workspaces={data} reload={reload} />} />
      <Route path="*" element={<p>This page does not exist. <Link className="underline" to="/">Go to contracts</Link></p>} />
    </Routes>
  );
}

function InWorkspace({ workspaces, reload }: { workspaces: Workspace[]; reload: () => void }) {
  const ws = workspaces.find((w) => w.id === useParams().ws);
  if (!ws) return <p>You do not have access to this workspace.</p>;
  const tab = ({ isActive }: { isActive: boolean }) => (isActive ? 'border-b-2 border-seal pb-1 font-semibold' : 'pb-1 text-muted');
  return (
    <>
      <nav className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Link to="/workspaces" className="font-display text-lg font-bold">{ws.name}</Link>
        <NavLink to={`/w/${ws.id}`} end className={tab}>Contracts</NavLink>
        <NavLink to={`/w/${ws.id}/register`} className={tab}>Register</NavLink>
        <NavLink to={`/w/${ws.id}/settings`} className={tab}>Settings</NavLink>
      </nav>
      <Routes>
        <Route index element={<ContractsPage ws={ws} />} />
        <Route path="contracts/:id" element={<ContractPage ws={ws} />} />
        <Route path="reviews/:id" element={<ReviewPage ws={ws} />} />
        <Route path="register" element={<RegisterPage ws={ws} />} />
        <Route path="settings" element={<SettingsPage ws={ws} onChange={reload} />} />
      </Routes>
    </>
  );
}

function Home({ workspaces, reload }: { workspaces: Workspace[]; reload: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const { error, busy, run } = useAction();
  const go = useNavigate();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="font-display text-2xl font-bold">Workspaces</h1>
      <p className="text-sm text-muted">Use one workspace for each client or firm. Contracts are never shared between them.</p>
      <Problem text={error} />
      {workspaces.length > 0 && <ul className="divide-y divide-edge rounded border border-edge bg-white">
        {workspaces.map((w) => <li key={w.id}><Link className="flex justify-between p-4 hover:bg-parch" to={`/w/${w.id}`}><span className="font-semibold">{w.name}</span><span className="text-sm text-muted">{w.role}</span></Link></li>)}
      </ul>}
      <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { const w = await post<{ id: string }>('/workspaces/', { name }); reload(); go(`/w/${w.id}`); }); }}>
        <label className="flex-1 text-sm font-semibold">New workspace name<input className="field mt-1" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn" disabled={busy}>Create</button>
      </form>
      <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await post('/join/', { code }); setCode(''); reload(); }); }}>
        <label className="flex-1 text-sm font-semibold">Invite code<input className="field mt-1" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <button className="btn" disabled={busy}>Join</button>
      </form>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
