'use client';

import { useState } from 'react';
import { API_BASE } from '@/lib/api';
import { Alert, Badge, Button, formatDate, input, panel } from '@/components/panel/ui';

export interface FinePushRow {
  userId: string;
  name?: string;
  count: number;
  checkedAt?: string;
}

const DEFAULT_TITLE = '{name}, ჯარიმა გაქვს შესამოწმებელი 🚨';
const DEFAULT_BODY =
  '{name}, {date}-ის მონაცემით {count} ჯარიმა გქონდა გადასახდელი. შემოდი MARTE-ში, შეამოწმე და გადაიხადე უპროცენტოდ 🙂';

/** ერთ მომხმარებელზე ერთი push: მანქანების ჯარიმები იკრიბება, თარიღი ბოლო შემოწმებისაა */
function groupByUser(rows: FinePushRow[]): FinePushRow[] {
  const users = new Map<string, FinePushRow>();
  for (const row of rows) {
    if (!row.userId || !row.count) continue;
    const user = users.get(row.userId);
    if (!user) {
      users.set(row.userId, { ...row });
      continue;
    }
    user.count += row.count;
    if ((row.checkedAt ?? '') > (user.checkedAt ?? '')) user.checkedAt = row.checkedAt;
  }
  return [...users.values()].sort((a, b) => b.count - a.count);
}

function fill(template: string, row: FinePushRow): string {
  const name = row.name?.trim();
  // უსახელო მომხმარებელს მიმართვა საერთოდ ეჭრება
  const text = name ? template.replaceAll('{name}', name) : template.replace(/\{name\}[,!]?\s*/g, '');
  return text
    .replaceAll('{count}', String(row.count))
    .replaceAll('{date}', row.checkedAt ? formatDate(row.checkedAt) : 'ბოლო შემოწმებ');
}

type Group = 'all' | 'premium' | 'free';

export default function FinesPush({
  kind,
  rows,
  premiumUserIds,
}: {
  kind: 'patrol' | 'municipal';
  rows: FinePushRow[];
  /** null: Premium სტატუსი უცნობია */
  premiumUserIds: Set<string> | null;
}) {
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [group, setGroup] = useState<Group>('all');
  /** ხელით შეცვლილი მონიშვნები არჩეული ჯგუფის ზემოდან */
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const users = groupByUser(rows);
  const inGroup = (userId: string, g: Group) =>
    g === 'all' || (premiumUserIds !== null && premiumUserIds.has(userId) === (g === 'premium'));
  const isSelected = (userId: string) => inGroup(userId, group) !== toggled.has(userId);
  const selected = users.filter((u) => isSelected(u.userId));
  const groups: { key: Group; label: string }[] = [
    { key: 'all', label: 'ყველა ჯარიმიანი' },
    { key: 'premium', label: 'პრემიუმიანი ჯარიმიანები' },
    { key: 'free', label: 'არაპრემიუმიანი ჯარიმიანები' },
  ];

  const selectGroup = (g: Group) => {
    setGroup(g);
    setToggled(new Set());
  };

  const toggle = (userId: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });

  const send = async () => {
    if (!confirm(`გაიგზავნოს push ${selected.length} მომხმარებელთან?`)) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch(`${API_BASE}/notifications/broadcast-personalized`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: selected.map((u) => ({ userId: u.userId, title: fill(title, u), body: fill(body, u) })),
          data:
            kind === 'patrol'
              ? { type: 'garage_fines_reminder', screen: 'GarageFines' }
              : { type: 'municipal_fines_reminder', screen: 'MunicipalFines' },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.message || `HTTP ${res.status}`);
      setResult({ ok: true, text: json.message || 'გაიგზავნა' });
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message || 'გაგზავნა ვერ მოხერხდა' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`${panel} space-y-3 p-4 text-sm`}>
      <div className="font-medium">Push ჯარიმიან მომხმარებლებს</div>
      <div className="text-xs text-gray-500">{'{name} სახელი, {count} ჯარიმების რაოდენობა, {date} ბოლო შემოწმების თარიღი'}</div>
      <input aria-label="სათაური" value={title} onChange={(e) => setTitle(e.target.value)} className={`${input} w-full`} />
      <textarea aria-label="ტექსტი" value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={`${input} w-full`} />
      {selected[0] && (
        <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
          <div className="font-semibold">{fill(title, selected[0])}</div>
          <div>{fill(body, selected[0])}</div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-500">მონიშვნა:</span>
        {groups.map((g) => (
          <Button
            key={g.key}
            small
            variant={group === g.key ? 'primary' : 'secondary'}
            aria-pressed={group === g.key}
            disabled={g.key !== 'all' && !premiumUserIds}
            onClick={() => selectGroup(g.key)}
          >
            {g.label}
            {(g.key === 'all' || premiumUserIds) && ` (${users.filter((u) => inGroup(u.userId, g.key)).length})`}
          </Button>
        ))}
      </div>
      <div className="max-h-56 space-y-1 overflow-auto">
        {users.map((u) => (
          <label key={u.userId} className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={isSelected(u.userId)} onChange={() => toggle(u.userId)} />
            {u.name || u.userId}: {u.count} ჯარიმა{u.checkedAt ? `, ${formatDate(u.checkedAt)}` : ''}
            {premiumUserIds?.has(u.userId) && <Badge tone="green">Premium</Badge>}
          </label>
        ))}
        {!users.length && <div className="text-gray-500">ჯარიმიანი მომხმარებელი სიაში არ არის</div>}
      </div>
      {result && <Alert tone={result.ok ? 'green' : 'red'}>{result.text}</Alert>}
      <Button variant="primary" onClick={() => void send()} disabled={sending || !selected.length || !title.trim() || !body.trim()}>
        {sending ? 'იგზავნება...' : `გაგზავნა (${selected.length})`}
      </Button>
    </div>
  );
}
