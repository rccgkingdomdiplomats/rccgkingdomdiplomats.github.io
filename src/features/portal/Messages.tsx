import { useEffect, useState, type FormEvent } from 'react';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { orgWhere, useAction, useDoc, useList } from '@/services/data';
import { Button, Card, Empty, ErrorNote, PageHeader } from '@/components/ui';
import { formatDateTime } from '@/utils/format';
import type { Row } from '@/services/types';

export function Messages() {
  const { profile } = useSession();
  const me = profile!;
  const mine = useDoc('directory', me.id);
  const people = useList('directory', { where: orgWhere, enabled: !!mine.data });
  const conversations = useList('conversations', { where: [['participantUids', 'array-contains', me.id]] });
  const [open, setOpen] = useState('');
  const optIn = useAction(async (on: boolean) => on
    ? backend.set('directory', me.id, { organizationId: me.organizationId, name: me.displayName })
    : backend.remove('directory', me.id));
  const start = useAction(async (uid: string) => {
    const id = [me.id, uid].sort().join('_');
    if (!conversations.rows.some((c) => c.id === id)) {
      await backend.set('conversations', id, {
        organizationId: me.organizationId, participantUids: [me.id, uid], createdBy: me.id,
        participantNames: { [me.id]: me.displayName, [uid]: people.rows.find((p) => p.id === uid)?.name ?? '' }, lastMessageAt: backend.now(),
      });
    }
    setOpen(id);
  });
  const title = (c: Row) => c.participantUids.filter((u: string) => u !== me.id).map((u: string) => c.participantNames?.[u] ?? 'Member').join(', ');
  return (
    <>
      <PageHeader title="Messages" description="Only the two people in a conversation can read it. Messages are not end-to-end encrypted." />
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!mine.data} onChange={(e) => optIn.mutate(e.target.checked)} />
        Let other members find me by name and message me
      </label>
      <ErrorNote error={optIn.error ?? start.error ?? conversations.error} />
      {mine.data && (
        <select className="input mb-4 max-w-sm" aria-label="Start a conversation" value="" onChange={(e) => e.target.value && start.mutate(e.target.value)}>
          <option value="">Start a conversation with…</option>
          {people.rows.filter((p) => p.id !== me.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
        <Card>
          {conversations.rows.length === 0 ? <p className="text-sm text-slate-500">No conversations yet.</p> : conversations.rows.map((c) => (
            <button key={c.id} type="button" onClick={() => setOpen(c.id)} className={`block w-full rounded p-2 text-left text-sm ${open === c.id ? 'bg-slate-100 font-semibold' : ''}`}>{title(c)}</button>))}
        </Card>
        {open ? <Thread key={open} id={open} /> : <Empty>Choose a conversation.</Empty>}
      </div>
    </>
  );
}

function Thread({ id }: { id: string }) {
  const { profile } = useSession();
  const me = profile!;
  const [messages, setMessages] = useState<Row[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>(null);
  const col = `conversations/${id}/messages`;
  useEffect(() => backend.listen(col, { orderBy: ['createdAt', 'desc'], limit: 100 }, (rows) => setMessages([...rows].reverse()), setError), [col]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    try {
      await backend.set(col, backend.newId(col), { senderUid: me.id, body, createdAt: backend.now() });
      setText('');
    } catch (err) { setError(err); }
  }
  async function report(m: Row) {
    const reason = prompt('Why are you reporting this message? An administrator will see the message and your reason.');
    if (!reason) return;
    await backend.set('messageReports', backend.newId('messageReports'), {
      organizationId: me.organizationId, conversationId: id, reporterUid: me.id, body: m.body, reason: reason.slice(0, 500), createdAt: backend.now(),
    }).then(() => alert('Reported.'), setError);
  }
  return (
    <Card>
      <ErrorNote error={error} />
      <ol aria-live="polite" className="mb-3 flex max-h-96 flex-col gap-2 overflow-y-auto">
        {messages.map((m) => (
          <li key={m.id} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${m.senderUid === me.id ? 'self-end bg-blue-50' : 'self-start bg-slate-100'}`}>
            <p className="whitespace-pre-line">{m.body}</p>
            <p className="text-xs text-slate-500">{formatDateTime(m.createdAt)}{m.senderUid !== me.id && <button type="button" className="ml-2 underline" onClick={() => report(m)}>Report</button>}</p>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="flex gap-2">
        <input className="input" aria-label="Message" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        <Button type="submit">Send</Button>
      </form>
    </Card>
  );
}
