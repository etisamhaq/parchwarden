import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { get, post, signOut, whenSignedOut, Workspace } from '../api';
import { CloudNotice, Loading, Logo, Problem, useAction, useLoad, usePage } from '../ui';
import { Account } from './Account';
import { ContractPage } from './ContractPage';
import { ContractsPage } from './ContractsPage';
import { Dashboard } from './Dashboard';
import { Messages } from './Messages';
import { RegisterPage } from './RegisterPage';
import { ReviewPage } from './ReviewPage';
import { SettingsPage } from './SettingsPage';
import { SignIn } from './SignIn';

interface Me { email: string; runs_server: boolean }

/** Everything behind sign-in, plus the sign-in and sign-up pages. */
export default function App() {
  const [signedIn, setSignedIn] = useState(false);
  const cloud = useLoad(() => get<{ cloud_test_host: string }>('/server/'), 'server').data?.cloud_test_host;
  const { pathname } = useLocation();
  const go = useNavigate();
  useEffect(() => whenSignedOut(() => setSignedIn(false)), []);
  const entry = pathname === '/login' || pathname === '/signup';
  if (signedIn) return entry ? <Navigate to="/app" replace /> : <Inside cloud={cloud} />;
  // Signing in on a deep link stays on that page.
  return <SignIn key={pathname === '/signup' ? 'new' : 'old'} isNew={pathname === '/signup'} cloud={cloud} onDone={() => { setSignedIn(true); if (entry) go('/app', { replace: true }); }} />;
}

function Inside({ cloud }: { cloud?: string }) {
  const { data, error, reload } = useLoad(() => get<Workspace[]>('/workspaces/'), 'workspaces');
  const last = useRef('');
  const me = useLoad(() => get<Me>('/auth/me/'), 'me').data;
  if (!data) return <div className="p-8">{error ? <Problem text={error} /> : <Loading />}</div>;
  const frame = (page: ReactNode, ws?: Workspace) => {
    if (ws) last.current = ws.id;
    // Account pages keep the menu of the workspace the user came from.
    const shown = data.find((w) => w.id === last.current) ?? (data.length === 1 ? data[0] : undefined);
    return <Shell cloud={cloud} me={me} ws={shown} many={data.length > 1}>{page}</Shell>;
  };
  return (
    <Routes>
      <Route path="/app" element={data.length === 1 ? <Navigate to={`/w/${data[0].id}`} replace /> : frame(<Workspaces workspaces={data} reload={reload} />)} />
      <Route path="/app/workspaces" element={frame(<Workspaces workspaces={data} reload={reload} />)} />
      <Route path="/app/account" element={frame(me ? <Account email={me.email} /> : <Loading />)} />
      <Route path="/app/messages" element={frame(<Messages />)} />
      <Route path="/w/:ws/*" element={<InWorkspace workspaces={data} reload={reload} frame={frame} />} />
      <Route path="*" element={frame(<p>This page doesn’t exist. <Link className="link" to="/app">Go to your dashboard</Link></p>)} />
    </Routes>
  );
}

function InWorkspace({ workspaces, reload, frame }: { workspaces: Workspace[]; reload: () => void; frame: (page: ReactNode, ws?: Workspace) => ReactNode }) {
  const { ws: id } = useParams();
  const ws = workspaces.find((w) => w.id === id);
  if (!ws) return frame(<p>You don’t have access to this workspace. <Link className="link" to="/app/workspaces">See your workspaces</Link></p>);
  return frame(
    <Routes>
      <Route index element={<Dashboard ws={ws} />} />
      <Route path="contracts" element={<ContractsPage key={ws.id} ws={ws} />} />
      <Route path="contracts/:id" element={<ContractPage ws={ws} />} />
      <Route path="reviews/:id" element={<ReviewPage ws={ws} />} />
      <Route path="register" element={<RegisterPage ws={ws} />} />
      <Route path="settings" element={<SettingsPage key={ws.id} ws={ws} onChange={reload} />} />
      <Route path="*" element={<p>This page doesn’t exist. <Link className="link" to={`/w/${ws.id}`}>Go to the dashboard</Link></p>} />
    </Routes>, ws);
}

function Shell({ cloud, me, ws, many, children }: { cloud?: string; me: Me | null; ws?: Workspace; many: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  const item = ({ isActive }: { isActive: boolean }) => `block rounded-md px-3 py-2.5 font-semibold ${isActive ? 'bg-marker text-ink' : 'text-white/90 hover:bg-moss'}`;
  return (
    <div className="flex min-h-dvh flex-col bg-mist">
      <a href="#content" className="btn-marker absolute left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <CloudNotice host={cloud} />
      <div className="flex-1 lg:grid lg:grid-cols-[15.5rem_1fr]">
        <header className="on-ink bg-ink text-white">
          <div className="flex flex-col lg:sticky lg:top-0 lg:h-dvh lg:p-4">
            <div className="flex h-16 items-center justify-between px-5 lg:px-2">
              <Link to="/app"><Logo /></Link>
              <button type="button" className="h-11 font-semibold lg:hidden" aria-expanded={open} aria-controls="app-menu" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
            </div>
            <div id="app-menu" className={`${open ? 'flex' : 'hidden'} flex-1 flex-col gap-1 px-3 pb-4 lg:mt-6 lg:flex lg:px-0 lg:pb-0`}>
              {ws && (
                <nav aria-label="Workspace" className="space-y-1">
                  <p className="truncate px-3 pb-2 text-sm text-white/75">{ws.name}</p>
                  <NavLink to={`/w/${ws.id}`} end className={item}>Dashboard</NavLink>
                  <NavLink to={`/w/${ws.id}/contracts`} className={({ isActive }) => item({ isActive: isActive || pathname.includes('/reviews/') })}>Contracts</NavLink>
                  <NavLink to={`/w/${ws.id}/register`} className={item}>Register</NavLink>
                  <NavLink to={`/w/${ws.id}/settings`} className={item}>Settings</NavLink>
                </nav>
              )}
              <nav aria-label="Account" className="mt-6 space-y-1 border-t border-white/20 pt-4 lg:mt-auto">
                <NavLink to="/app/workspaces" className={item}>{many ? 'Switch workspace' : 'Workspaces'}</NavLink>
                {me?.runs_server && <NavLink to="/app/messages" className={item}>Messages</NavLink>}
                <NavLink to="/app/account" className={item}>Account</NavLink>
                <button type="button" className="block w-full rounded-md px-3 py-2.5 text-left font-semibold text-white/90 hover:bg-moss" onClick={signOut}>Sign out</button>
              </nav>
            </div>
          </div>
        </header>
        <main id="content" tabIndex={-1} className="min-w-0 px-5 py-8 outline-none sm:px-8 lg:px-12 lg:py-10"><div className="mx-auto max-w-6xl">{children}</div></main>
      </div>
    </div>
  );
}

function Workspaces({ workspaces, reload }: { workspaces: Workspace[]; reload: () => void }) {
  usePage('Workspaces');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const { error, busy, run } = useAction();
  const go = useNavigate();
  return (
    <div className="max-w-2xl space-y-8">
      <div><h1 className="text-3xl font-extrabold tracking-tight">{workspaces.length ? 'Workspaces' : 'Create your first workspace'}</h1><p className="mt-2 text-muted">Use one for each client or firm. Contracts are never shared between them.</p></div>
      <Problem text={error} />
      {workspaces.length > 0 && <ul className="divide-y divide-edge overflow-hidden rounded-lg border border-edge bg-white">
        {workspaces.map((w) => <li key={w.id}><Link className="flex justify-between gap-4 p-4 hover:bg-mist" to={`/w/${w.id}`}><span className="font-bold">{w.name}</span><span className="text-sm text-muted">{w.role}</span></Link></li>)}
      </ul>}
      <div className="grid gap-6 sm:grid-cols-2">
        <form className="panel space-y-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { const w = await post<{ id: string }>('/workspaces/', { name }); reload(); go(`/w/${w.id}`); }); }}>
          <label className="block text-sm font-semibold">New workspace name<input className="field mt-1.5 font-normal" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="btn" disabled={busy}>Create</button>
        </form>
        <form className="panel space-y-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await post('/join/', { code }); setCode(''); reload(); }); }}>
          <label className="block text-sm font-semibold">Invite code<input className="field mt-1.5 font-normal" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <button className="btn-line" disabled={busy}>Join</button>
        </form>
      </div>
    </div>
  );
}
