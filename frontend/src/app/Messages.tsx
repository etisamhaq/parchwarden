import { del, get } from '../api';
import { Loading, Problem, useAction, useLoad, usePage } from '../ui';

interface Message { id: string; created_at: string; name: string; email: string; company: string; message: string }

/** Messages from the website's contact form. Only the person who runs the server sees them. */
export function Messages() {
  usePage('Messages');
  const { data, error, reload } = useLoad(() => get<Message[]>('/messages/'), 'messages');
  const { error: failed, busy, run } = useAction();
  if (!data) return error ? <Problem text={error} /> : <Loading />;
  return (
    <div className="max-w-3xl space-y-6">
      <div><h1 className="text-3xl font-extrabold tracking-tight">Messages</h1><p className="mt-2 text-muted">From the contact form on the website. They’re deleted after 180 days.</p></div>
      <Problem text={failed} />
      {data.length === 0 && <p className="rounded-lg border-2 border-dashed border-edge p-10 text-center text-muted">No messages yet.</p>}
      {data.map((m) => (
        <article key={m.id} className="panel sm:p-6">
          <div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg font-bold">{m.name}{m.company && `, ${m.company}`}</h2><time className="text-sm text-muted" dateTime={m.created_at}>{new Date(m.created_at).toLocaleString()}</time></div>
          <p className="mt-3 whitespace-pre-wrap break-words">{m.message}</p>
          <div className="mt-4 flex flex-wrap gap-5"><a className="link break-all" href={`mailto:${encodeURIComponent(m.email).replace('%40', '@')}`}>Reply to {m.email}</a><button className="text-redline underline" disabled={busy} onClick={() => { if (window.confirm('Delete this message?')) void run(async () => { await del(`/messages/${m.id}/`); reload(); }); }}>Delete</button></div>
        </article>
      ))}
    </div>
  );
}
