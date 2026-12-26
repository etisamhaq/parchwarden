import { Link } from 'react-router-dom';
import { usePage } from '../ui';

export default function NotFound() {
  usePage('Page not found');
  return <div className="wrap py-24 md:py-36"><h1 className="text-hero font-extrabold"><span className="stroke stroke-draw">This page is missing</span></h1><p className="mt-6 max-w-xl text-lead text-muted">We’re better at finding missing clauses. The address may be old or mistyped.</p><Link to="/" className="btn mt-8">Go to the home page</Link></div>;
}
