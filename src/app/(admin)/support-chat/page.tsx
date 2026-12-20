'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, PageHeader, Tabs, input, panel } from '@/components/panel/ui';
import CustomerCard from '@/components/support/CustomerCard';
import ChatBroadcast from '@/components/support/ChatBroadcast';

type Thread = {
  userId: string;
  userDisplayName?: string;
  lastMessage: string;
  lastAt: number;
  lastSender: 'user' | 'agent';
  awaitingAgentReply?: boolean;
  /** Missing while the backend has no closing yet. */
  closed?: boolean;
};

type Message = { id: string; text: string; sender: 'user' | 'agent'; ts: number };

type Tab = 'waiting' | 'all' | 'closed';

const POLL_MS = 10_000;

/** The answers the team already sends most often. */
const QUICK_REPLIES = [
  'გამარჯობა, რით შეგვიძლია დაგეხმაროთ?',
  'გამარჯობა, გაუქმებულია თქვენი პრემიუმ პაკეტი',
  'დაგირიცხეთ',
  'კოდი მოგივიდოდათ',
  'გამარჯობა, დაგიკავშირდნენ?',
  'პირიქით',
];

const waiting = (t: Thread) => t.lastSender === 'user' && !t.closed;
const nameOf = (t: Thread) => t.userDisplayName?.trim() || t.userId;
const time = (ts: number) => new Intl.DateTimeFormat('ka-GE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts));

async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/support-chat/${path}`, {
    cache: 'no-store',
    ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : JSON.stringify(data?.message || data));
  return data as T;
}

function beep() {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    volume.gain.value = 0.08;
    tone.frequency.value = 880;
    tone.connect(volume).connect(audio.destination);
    tone.onended = () => audio.close();
    tone.start();
    tone.stop(audio.currentTime + 0.18);
  } catch {
    // Browsers may refuse sound before the first click.
  }
}

export default function SupportChatAdminPage() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('waiting');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'chats' | 'all'>('chats');
  const [showList, setShowList] = useState(true);
  const [showInfo, setShowInfo] = useState(true);
  const selectedRef = useRef('');
  const newest = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    const data = await request<Thread[]>('threads');
    const list = Array.isArray(data) ? data : [];
    const latest = Math.max(0, ...list.filter((t) => t.lastSender === 'user').map((t) => t.lastAt));
    if (newest.current && latest > newest.current) beep();
    newest.current = latest || newest.current;
    setThreads(list);
  }, []);

  const loadMessages = useCallback(async (userId: string) => {
    const data = await request<Message[]>(`thread/${encodeURIComponent(userId)}/messages`);
    // The operator may have switched threads while this was on its way.
    if (selectedRef.current === userId) setMessages(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    loadThreads()
      .catch(() => setError('საუბრები ვერ ჩაიტვირთა'))
      .finally(() => setLoading(false));
    const timer = setInterval(() => {
      // Opening a thread marks it read, so a hidden tab must not poll.
      if (document.hidden) return;
      loadThreads().catch(() => {});
      if (selectedRef.current) loadMessages(selectedRef.current).catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [loadThreads, loadMessages]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages.length, selected]);

  const open = (userId: string) => {
    selectedRef.current = userId;
    setSelected(userId);
    setMessages([]);
    setDraft('');
    setError('');
    loadMessages(userId)
      .then(loadThreads)
      .catch(() => setError('მესიჯები ვერ ჩაიტვირთა'));
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || !selected || sending) return;
    setSending(true);
    setError('');
    try {
      await request('reply', { userId: selected, text });
      setDraft('');
      await Promise.all([loadMessages(selected), loadThreads()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'გაგზავნა ვერ მოხერხდა');
    } finally {
      setSending(false);
    }
  };

  const current = threads.find((t) => t.userId === selected);

  const toggleClosed = async () => {
    if (!current) return;
    try {
      await request(`thread/${encodeURIComponent(current.userId)}/close`, { closed: !current.closed });
      await loadThreads();
    } catch {
      setError('დახურვა ვერ მოხერხდა');
    }
  };

  const has: Record<Tab, (t: Thread) => boolean> = { waiting, all: () => true, closed: (t) => !!t.closed };
  const term = query.trim().toLowerCase();
  const visible = threads
    .filter(has[tab])
    .filter((t) => !term || `${nameOf(t)} ${t.userId} ${t.lastMessage}`.toLowerCase().includes(term));
  const count = (key: Tab) => threads.filter(has[key]).length;

  return (
    <div className="space-y-4">
      <PageHeader title="საპორტის ჩატი" description="ახალი მესიჯები თავისით ჩნდება" />
      {error && <Alert>{error}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { key: 'chats', label: 'ჩატები' },
            { key: 'all', label: 'ყველასთან მიწერა' },
          ]}
        />
        {mode === 'chats' && (
          <div className="hidden gap-2 lg:flex">
            <Button small aria-pressed={showList} onClick={() => setShowList((v) => !v)}>
              {showList ? '⇤ საუბრების დაკეცვა' : '⇥ საუბრების გახსნა'}
            </Button>
            <Button small aria-pressed={showInfo} onClick={() => setShowInfo((v) => !v)}>
              {showInfo ? 'ინფოს დაკეცვა ⇥' : 'ინფოს გახსნა ⇤'}
            </Button>
          </div>
        )}
      </div>

      {mode === 'all' ? (
        <ChatBroadcast />
      ) : (
      <div
        className={`grid gap-4 lg:h-[calc(100vh-270px)] lg:min-h-[480px] ${
          showList
            ? showInfo
              ? 'lg:grid-cols-[300px_minmax(0,1fr)_260px]'
              : 'lg:grid-cols-[300px_minmax(0,1fr)]'
            : showInfo
              ? 'lg:grid-cols-[minmax(0,1fr)_260px]'
              : 'lg:grid-cols-1'
        }`}
      >
        <div className={`${panel} flex min-h-0 flex-col gap-2 p-3 ${showList ? '' : 'lg:hidden'}`}>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: 'waiting', label: `ელოდება ${count('waiting')}` },
              { key: 'all', label: `ყველა ${count('all')}` },
              { key: 'closed', label: `დახურული ${count('closed')}` },
            ]}
          />
          <input className={input} placeholder="ძებნა: სახელი, ნომერი, ტექსტი" value={query} onChange={(e) => setQuery(e.target.value)} />
          {loading && <p className="text-sm text-gray-500">იტვირთება…</p>}
          {!loading && !visible.length && <p className="py-6 text-center text-sm text-gray-500">საუბარი არ არის</p>}
          <ul className="max-h-[360px] min-h-0 flex-1 space-y-1 overflow-y-auto lg:max-h-none">
            {visible.map((t) => (
              <li key={t.userId}>
                <button
                  type="button"
                  onClick={() => open(t.userId)}
                  className={`w-full rounded-[10px] px-3 py-2 text-left text-sm ${selected === t.userId ? 'bg-[#ebebee] dark:bg-white/10' : 'hover:bg-gray-50 dark:hover:bg-white/5'}`}
                >
                  <span className="flex items-center gap-2">
                    {waiting(t) && t.awaitingAgentReply && <span className="size-2 shrink-0 rounded-full bg-error-500" aria-label="წაუკითხავი" />}
                    <span className="min-w-0 flex-1 truncate font-medium dark:text-gray-100">{nameOf(t)}</span>
                  </span>
                  <span className="line-clamp-1 text-gray-500">{t.lastSender === 'agent' ? 'თქვენ: ' : ''}{t.lastMessage}</span>
                  <span className="block text-xs text-gray-400">{time(t.lastAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${panel} flex min-h-[420px] flex-col p-3 lg:min-h-0`}>
          {!selected ? (
            <p className="m-auto text-sm text-gray-500">აირჩიე საუბარი</p>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="truncate font-medium dark:text-white">{current ? nameOf(current) : selected}</p>
                {typeof current?.closed === 'boolean' && (
                  <Button small onClick={toggleClosed}>{current.closed ? 'ხელახლა გახსნა' : 'დახურვა'}</Button>
                )}
              </div>
              <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-[10px] bg-gray-50 p-3 dark:bg-white/5">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.sender === 'agent' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                        m.sender === 'agent' ? 'bg-brand-500 text-white' : 'border border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100'
                      }`}
                    >
                      <div className="whitespace-pre-wrap break-words">{m.text}</div>
                      <div className="mt-1 text-xs opacity-70">{time(m.ts)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="my-2 flex gap-1.5 overflow-x-auto">
                {QUICK_REPLIES.map((reply) => (
                  <Button key={reply} small className="shrink-0" onClick={() => setDraft(reply)}>{reply}</Button>
                ))}
              </div>
              <div className="flex items-end gap-2">
                <textarea
                  className={`${input} flex-1`}
                  rows={2}
                  placeholder="პასუხი… (Enter — გაგზავნა, Shift+Enter — ახალი ხაზი)"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    send();
                  }}
                />
                <Button variant="primary" onClick={send} disabled={sending || !draft.trim()}>{sending ? 'იგზავნება…' : 'გაგზავნა'}</Button>
              </div>
            </>
          )}
        </div>

        <div className={`${panel} min-h-0 overflow-y-auto p-3 ${showInfo ? '' : 'lg:hidden'}`}>
          {!selected || selected.startsWith('guest:') ? (
            <p className="text-sm text-gray-500">{selected ? 'სტუმარი — ანგარიში არ აქვს' : 'იუზერის ინფო აქ გამოჩნდება'}</p>
          ) : (
            <CustomerCard userId={selected} />
          )}
        </div>
      </div>
      )}
    </div>
  );
}
