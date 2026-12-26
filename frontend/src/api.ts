export type Status = 'met' | 'partial' | 'missing' | 'conflicting' | 'could_not_assess';
export type Role = 'owner' | 'reviewer' | 'viewer';

export interface Workspace { id: string; name: string; role: Role; retention_days: number }
export interface Summary { total_rules: number; counts: Record<Status, number>; complete: boolean; gap_score: number | null }
export interface ReviewBrief { id: string; status: 'queued' | 'running' | 'done' | 'failed'; progress: number; error: string; created_at: string }
export interface ContractBrief {
  id: string; workspace: string; vendor: string; title: string; reference: string;
  critical: boolean; subcontracting: boolean; delete_on: string;
  review: (ReviewBrief & { summary: Summary | null; undecided: number }) | null;
}
export interface Check { field: string; value: string; found: boolean }
export interface ContractFull extends ContractBrief {
  rules: number;
  documents: { id: string; name: string; warnings: string[]; pages: number | null }[];
  reviews: ReviewBrief[];
  register: Check[] | null;
}
export interface Answer {
  rule_id: string; title: string; reference: string; requirement: string;
  severity: 'critical' | 'high' | 'medium' | 'low'; status: Status; quote: string; gap: string; fix: string;
  note: string; document_name: string; location: string; quote_start: number | null; quote_end: number | null; comment?: string;
}
export interface Finding {
  id: string; document: string | null; result: Answer; final: Answer; decision: object | null;
  clause: string; decided_by: string | null; decided_at: string | null;
}
export interface Review extends ReviewBrief {
  contract: string; outdated: boolean; model: string; summary: Summary | null; findings: Finding[];
  rulepack: { name: string; version: string; legal_review: { status: string } };
}
export interface RegisterView {
  columns: string[];
  rows: { reference: string; provider: string; contract: string | null; checks: Check[] | null }[];
  not_in_register: { id: string; vendor: string; title: string; reference: string }[];
}

// Tokens are held in memory only. Signing in again after a reload is the price
// of never leaving them in browser storage.
// Empty when the site and the API share an address, as in the Docker install.
const API = import.meta.env.VITE_API_URL ?? '';
let access = '';
let refresh = '';
let onSignedOut: () => void = () => {};
export const whenSignedOut = (fn: () => void) => { onSignedOut = fn; };
export function signOut() { access = ''; refresh = ''; onSignedOut(); }

function message(data: unknown): string {
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) return data.map(message).join(' ');
  if (data && typeof data === 'object') {
    return Object.entries(data).map(([k, v]) => (k === 'detail' ? message(v) : `${k.replace(/_/g, ' ')}: ${message(v)}`)).join(' ');
  }
  return 'Something went wrong. Please try again.';
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  if (access) headers.Authorization = `Bearer ${access}`;
  const form = body instanceof FormData;
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(`${API}/api${path}`, { method, headers, body: form ? body : body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('The Parchwarden server could not be reached.');
  }
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  let res = await send(method, path, body);
  if (res.status === 401 && refresh) {
    const token = refresh;
    access = '';
    const renewed = await send('POST', '/auth/refresh/', { refresh: token });
    if (!renewed.ok) {
      signOut();
      throw new Error('Your session ended. Please sign in again.');
    }
    access = (await renewed.json()).access;
    res = await send(method, path, body);
  }
  if (!res.ok) throw new Error(message(await res.json().catch(() => null)));
  return res;
}

async function json<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await request(method, path, body);
  return (res.status === 204 ? undefined : await res.json()) as T;
}
export const get = <T,>(path: string) => json<T>('GET', path);
export const post = <T,>(path: string, body?: unknown) => json<T>('POST', path, body);
export const patch = <T,>(path: string, body: unknown) => json<T>('PATCH', path, body);
export const del = (path: string) => json<void>('DELETE', path);
export function upload<T>(path: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return json<T>('POST', path, form);
}
export async function download(path: string, name: string) {
  const url = URL.createObjectURL(await (await request('GET', path)).blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function changePassword(current: string, next: string) {
  const t = await post<{ access: string; refresh: string }>('/auth/password/', { current, new: next });
  access = t.access;
  refresh = t.refresh;
}

export async function signIn(email: string, password: string, invite?: string) {
  const isNew = invite !== undefined;
  const t = await post<{ access: string; refresh: string }>(isNew ? '/auth/register/' : '/auth/login/', isNew ? { email, password, invite } : { email, password });
  access = t.access;
  refresh = t.refresh;
}
