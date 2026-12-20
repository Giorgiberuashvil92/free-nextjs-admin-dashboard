'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, input, panel } from '@/components/panel/ui';
import ChatSegments, { EMPTY_SEGMENT, isFiltered, toFilter, type Segment } from './ChatSegments';

type Contact = { phone: string; userId: string; firstName?: string; lastName?: string };

const BATCH = 100;
/** How many rows are drawn; selecting still covers everyone who matches. */
const SHOWN = 200;
const NAME = '{სახელი}';

const fullName = (c: Contact) => [c.firstName, c.lastName].filter(Boolean).join(' ').trim();

/** Same rule as the backend, so the preview is what arrives. */
function render(template: string, name: string) {
  const first = name.trim().split(/\s+/)[0] || '';
  if (first) return template.split(NAME).join(first).trim();
  return template.replace(/[ \t]*,?[ \t]*\{სახელი\}/g, '').replace(/^[\s,!.:]+/, '').trim();
}

/** One text to many people, each in their own support chat in the app. */
export default function ChatBroadcast() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'red' | 'green'; text: string } | null>(null);
  const stop = useRef(false);
  const [segment, setSegment] = useState<Segment>(EMPTY_SEGMENT);
  const [audience, setAudience] = useState<{ key: string; ids: Set<string> }>();
  const [segmentError, setSegmentError] = useState(false);

  const filtered = isFiltered(segment);
  const segmentKey = JSON.stringify(toFilter(segment));
  // An answer counts only for the filters it was asked with.
  const inSegment = audience?.key === segmentKey ? audience.ids : undefined;
  const counting = filtered && !inSegment && !segmentError;

  useEffect(() => {
    if (!filtered) return;
    let stale = false;
    const timer = setTimeout(() => {
      fetch('/api/admin/support-chat/audience', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: segmentKey })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((body: { userIds: string[] }) => !stale && setAudience({ key: segmentKey, ids: new Set(body.userIds) }))
        .catch(() => !stale && setSegmentError(true));
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [segmentKey, filtered]);

  // A new segment starts with nothing marked, so nobody outside it gets the message.
  const changeSegment = (next: Segment) => {
    setSegment(next);
    setSegmentError(false);
    setSelected(new Set());
  };

  useEffect(() => {
    fetch('/api/proxy/users/phones', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((body) => {
        setContacts(((body?.data ?? []) as Contact[]).filter((c) => c.userId));
      })
      .catch(() => setNotice({ tone: 'red', text: 'იუზერები ვერ ჩაიტვირთა' }))
      .finally(() => setLoading(false));
    return () => {
      stop.current = true;
    };
  }, []);

  const matching = useMemo(() => {
    const term = query.trim().toLowerCase();
    const pool = filtered ? contacts.filter((c) => inSegment?.has(c.userId)) : contacts;
    return term ? pool.filter((c) => `${fullName(c)} ${c.phone}`.toLowerCase().includes(term)) : pool;
  }, [contacts, query, filtered, inSegment]);

  const recipients = useMemo(() => contacts.filter((c) => selected.has(c.userId)), [contacts, selected]);
  const allSelected = matching.length > 0 && matching.every((c) => selected.has(c.userId));
  const sample = recipients[0] ?? contacts[0];
  const preview = message.trim() ? render(message, sample ? fullName(sample) : '') : '';

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const c of matching) {
        if (allSelected) next.delete(c.userId);
        else next.add(c.userId);
      }
      return next;
    });

  const sendAll = async () => {
    if (!window.confirm(`${recipients.length} ადამიანს მიუვა ეს მესიჯი აპის საპორტის ჩატში. გავაგზავნო?`)) return;
    setSending(true);
    setNotice(null);
    stop.current = false;
    let done = 0;
    let sent = 0;
    let broken = false;
    setProgress({ done, total: recipients.length });
    while (done < recipients.length && !stop.current) {
      const batch = recipients.slice(done, done + BATCH);
      try {
        const res = await fetch('/api/admin/support-chat/broadcast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: message, userIds: batch.map((c) => c.userId) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        sent += ((await res.json()) as { sent: number }).sent;
        done += batch.length;
        setProgress({ done, total: recipients.length });
      } catch {
        broken = true;
        break;
      }
    }
    // Keep only the unsent selected, so pressing again never writes to anyone twice.
    setSelected(new Set(recipients.slice(done).map((c) => c.userId)));
    setNotice({
      tone: broken ? 'red' : 'green',
      text: `გაიგზავნა ${sent}${done < recipients.length ? `, დარჩა ${recipients.length - done} (მონიშნულია)` : ''}.${broken ? ' გაგზავნა შეწყდა — შეამოწმე, ბოლო პორცია მივიდა თუ არა.' : ''}`,
    });
    if (!broken && done === recipients.length) setMessage('');
    setSending(false);
  };

  return (
    <div className="space-y-4">
    <ChatSegments value={segment} onChange={changeSegment} disabled={sending} />
    {segmentError && <Alert tone="red">სეგმენტი ვერ დაითვალა — შეცვალე ფილტრი ან განაახლე გვერდი</Alert>}
    <div className="grid gap-4 lg:h-[calc(100vh-270px)] lg:min-h-[520px] lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className={`${panel} flex min-h-0 flex-col gap-2 p-3`}>
        <input className={input} placeholder="ძებნა: სახელი ან ნომერი" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 px-3 py-1 text-sm font-medium dark:text-gray-100">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={sending || !matching.length} />
          ყველას მონიშვნა ({matching.length})
          <span className="ml-auto text-gray-500">მონიშნული {recipients.length}</span>
        </label>
        {(loading || counting) && <p className="text-sm text-gray-500">იტვირთება…</p>}
        <ul className="max-h-[360px] min-h-0 flex-1 overflow-y-auto lg:max-h-none">
          {matching.slice(0, SHOWN).map((c) => (
            <li key={c.userId}>
              <label className="flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-white/5">
                <input type="checkbox" checked={selected.has(c.userId)} onChange={() => toggle(c.userId)} disabled={sending} />
                <span className="min-w-0 flex-1 truncate dark:text-gray-100">{fullName(c) || 'უსახელო'}</span>
                <span className="text-xs text-gray-400">{c.phone}</span>
              </label>
            </li>
          ))}
          {matching.length > SHOWN && (
            <li className="px-3 py-2 text-xs text-gray-400">ნაჩვენებია პირველი {SHOWN} — დანარჩენი ძებნით მოძებნე</li>
          )}
        </ul>
      </div>

      <div className={`${panel} flex min-h-0 flex-col gap-3 overflow-y-auto p-4`}>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <div className="flex min-h-[140px] flex-1 flex-col justify-end rounded-[10px] bg-gray-50 p-3 dark:bg-white/5">
          {preview ? (
            <>
              <p className="mb-1 self-end text-xs text-gray-400">ასე მიუვა: {(sample && fullName(sample)) || 'უსახელო'}</p>
              <div className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl bg-brand-500 px-3 py-2 text-sm text-white">{preview}</div>
            </>
          ) : (
            <p className="m-auto text-sm text-gray-500">მონიშნე ადრესატები და დაწერე ტექსტი</p>
          )}
        </div>
        <textarea
          className={input}
          rows={4}
          maxLength={1000}
          disabled={sending}
          placeholder={`მაგ: ${NAME}, გამარჯობა! რამე ხომ არ გაინტერესებს აპლიკაციაზე?`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
          <Button small disabled={sending} onClick={() => setMessage((m) => `${m}${NAME}`)}>+ სახელი</Button>
          <span>{message.length} სიმბოლო</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1" />
          {sending && progress && <Button onClick={() => (stop.current = true)}>შეჩერება</Button>}
          <Button variant="primary" disabled={sending || !message.trim() || !recipients.length} onClick={sendAll}>
            {sending && progress ? `იგზავნება ${progress.done}/${progress.total}` : `გაგზავნა (${recipients.length})`}
          </Button>
        </div>
      </div>
    </div>
    </div>
  );
}
