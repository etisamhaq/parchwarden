import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouteObject, RouterProvider } from 'react-router-dom';
import './index.css';
import { Loading } from './ui';

const App = lazy(() => import('./app/App'));
const app = <Suspense fallback={<div className="p-8"><Loading /></div>}><App /></Suspense>;

const Layout = lazy(() => import('./site/Layout'));
const page = (load: Parameters<typeof lazy>[0]) => { const Page = lazy(load); return <Page />; };
// The public website is only built for our own address, not for customers' installs.
// The setting is read here directly so the build can leave the pages out.
const site: RouteObject[] = import.meta.env.VITE_SITE === '1' ? [{
  element: <Suspense><Layout /></Suspense>,
  children: [
    { path: '/', element: page(() => import('./site/Home')) },
    { path: '/features', element: page(() => import('./site/Features')) },
    { path: '/rules', element: page(() => import('./site/Rules')) },
    { path: '/security', element: page(() => import('./site/Security')) },
    { path: '/pricing', element: page(() => import('./site/Pricing')) },
    { path: '/about', element: page(() => import('./site/About')) },
    { path: '/contact', element: page(() => import('./site/Contact')) },
    { path: '*', element: page(() => import('./site/NotFound')) },
  ],
}] : [{ path: '*', element: <Navigate to="/app" replace /> }];

// One layout route for the app, so moving between its pages keeps the session.
const router = createBrowserRouter([
  { element: app, children: ['/login', '/signup', '/app/*', '/w/*'].map((path) => ({ path, element: null })) },
  ...site,
]);

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
