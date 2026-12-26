import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Loading, Logo } from '../ui';

const NAV = [['/features', 'Features'], ['/rules', 'DORA rules'], ['/security', 'Security'], ['/pricing', 'Pricing'], ['/about', 'About']];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); if (!hash) window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname, hash]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  const item = ({ isActive }: { isActive: boolean }) => `py-2 font-medium decoration-[3px] underline-offset-8 hover:underline ${isActive ? 'underline' : ''}`;
  // The home page opens on pink, so its header does too.
  const pink = pathname === '/' && !open;
  return (
    <>
      <a href="#main" className="btn-marker absolute left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <header className={`sticky top-0 z-40 ${pink ? 'bg-copy' : 'border-b border-edge bg-white'}`}>
        <div className="wrap flex h-[4.5rem] items-center gap-8">
          <Link to="/" viewTransition aria-label="Parchwarden home" className="flex"><Logo /></Link>
          <nav aria-label="Main" className="hidden gap-7 text-[0.95rem] lg:flex">{NAV.map(([to, label]) => <NavLink key={to} to={to} viewTransition className={item}>{label}</NavLink>)}</nav>
          <div className="ml-auto hidden items-center gap-6 lg:flex">
            <Link to="/login" className="py-2 text-[0.95rem] font-medium hover:underline">Sign in</Link>
            <Link to="/contact" viewTransition className="btn py-2.5">Ask for a pilot</Link>
          </div>
          <button ref={toggle} type="button" aria-expanded={open} aria-controls="menu" className="ml-auto flex h-11 items-center gap-2 px-1 font-semibold lg:hidden" onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Menu'}
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d={open ? 'M5 5l10 10M15 5L5 15' : 'M3 7h14M3 13h14'} /></svg>
          </button>
        </div>
        {open && (
          <nav id="menu" aria-label="Main" className="wrap flex max-h-[calc(100dvh-4.5rem)] flex-col gap-1 overflow-y-auto border-t border-edge pb-6 pt-3 text-xl lg:hidden">
            {NAV.map(([to, label]) => <NavLink key={to} to={to} className={item}>{label}</NavLink>)}
            <Link to="/login" className="py-2 font-medium">Sign in</Link>
            <Link to="/contact" className="btn mt-3">Ask for a pilot</Link>
          </nav>
        )}
      </header>
      <main id="main" tabIndex={-1} className="min-h-[60vh] outline-none"><Suspense fallback={<div className="wrap"><Loading /></div>}><Outlet /></Suspense></main>
      <footer className="on-ink bg-ink text-white">
        <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-white/80">Checks ICT vendor contracts against DORA, on a server you control. A tool for people who review contracts. It isn’t legal advice.</p>
          </div>
          <nav aria-label="Product" className="flex flex-col gap-3">{NAV.slice(0, 4).map(([to, label]) => <Link key={to} to={to} className="hover:underline">{label}</Link>)}</nav>
          <nav aria-label="Company" className="flex flex-col gap-3"><Link to="/about" className="hover:underline">About</Link><Link to="/contact" className="hover:underline">Contact</Link><Link to="/login" className="hover:underline">Sign in</Link><Link to="/signup" className="hover:underline">Join with an invite</Link></nav>
        </div>
      </footer>
    </>
  );
}

/** The closing invitation shared by several pages. */
export const Invite = ({ title = 'Bring us five contracts', text = 'Tell us how many vendor contracts you have and what worries you about them. We’ll reply with what a pilot would cover and what it would cost.', action = 'Ask for a pilot' }) => (
  <section className="bg-copy">
    <div className="wrap grid items-end gap-8 py-20 md:grid-cols-[1.5fr_1fr] md:py-28">
      <div><h2 className="text-title font-extrabold">{title}</h2><p className="mt-4 max-w-xl text-lead">{text}</p></div>
      <div className="flex flex-wrap gap-3 md:justify-end"><Link to="/contact" className="btn">{action}</Link><Link to="/pricing" className="btn-line">Size your pilot</Link></div>
    </div>
  </section>
);

export const Intro = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="wrap pb-12 pt-14 md:pb-16 md:pt-24"><h1 className="max-w-4xl text-hero font-extrabold">{title}</h1><div className="mt-6 max-w-2xl text-lead text-muted">{children}</div></div>
);
