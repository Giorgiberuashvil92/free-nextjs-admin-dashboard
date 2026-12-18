'use client';

import React, { useState } from 'react';
import { Alert, Badge, Button, Drawer, Table, formatDate, input, panel } from '@/components/panel/ui';
import { formatPhone, phoneHref, type Lead, type State } from './sources';
import type { LeadsState } from './useLeads';

const tones = { new: 'orange', progress: 'gray', done: 'green' } as const;

export default function LeadList({ data, children }: { data: LeadsState; children?: React.ReactNode }) {
  const { source, leads, total, offset, setOffset, loading, busy, error, load, save } = data;
  const [filter, setFilter] = useState<'all' | State>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');

  const term = query.trim().toLowerCase();
  const visible = leads.filter((l) => (filter === 'all' || l.state === filter) && (!term || l.search.includes(term)));
  const open = leads.find((l) => l.id === openId);
  const hasProgress = source.endpoint === '/delivery-leads' || source.endpoint === '/part-leads';
  const filters: { key: 'all' | State; label: string }[] = [
    { key: 'all', label: 'ყველა' },
    { key: 'new', label: hasProgress ? 'ახალი' : 'დასარეკი' },
    ...(hasProgress ? [{ key: 'progress' as const, label: 'მიმდინარე' }] : []),
    { key: 'done', label: hasProgress ? 'დასრულებული' : 'დარეკილი' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <Button key={f.key} small variant={filter === f.key ? 'primary' : 'secondary'} onClick={() => setFilter(f.key)}>
            {f.label} {f.key === 'all' ? leads.length : leads.filter((l) => l.state === f.key).length}
          </Button>
        ))}
        <input className={`${input} ml-auto w-full sm:w-72`} placeholder="ძებნა: სახელი, ნომერი, პროდუქტი" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button onClick={load} disabled={loading}>განახლება</Button>
        {children}
      </div>

      {error && <Alert>{error}</Alert>}

      <div className={panel}>
        <Table
          head={['ვინ', 'ტელეფონი', 'რა', 'თარიღი', 'სტატუსი']}
          empty={visible.length ? undefined : loading ? 'იტვირთება…' : error ? 'მონაცემები მიუწვდომელია' : 'მოთხოვნები არ არის'}
        >
          {visible.map((l) => (
            <tr key={l.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => setOpenId(l.id)}>
              <td className="font-medium">
                <button type="button" className="text-left hover:text-brand-500">{l.name}</button>
              </td>
              <td className="whitespace-nowrap tabular-nums">
                {l.phone ? (
                  <a href={phoneHref(l.phone)} className="text-brand-500 hover:underline" onClick={(e) => e.stopPropagation()}>{formatPhone(l.phone)}</a>
                ) : '—'}
              </td>
              <td className="max-w-xs">
                <p className="truncate">{l.what}</p>
                {l.whatSub && <p className="truncate text-xs text-gray-500">{l.whatSub}</p>}
              </td>
              <td className="whitespace-nowrap">{formatDate(l.date)}</td>
              <td>
                <div className="flex items-center justify-between gap-3">
                  <Badge tone={tones[l.state]}>{l.stateLabel}</Badge>
                  {l.next && (
                    <Button small disabled={busy === l.id} onClick={(e) => { e.stopPropagation(); save(l, l.next!.body); }}>
                      {l.next.label}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </div>

      {source.paged && total > source.limit && (
        <div className="flex items-center justify-end gap-3 text-sm text-gray-500">
          <Button small disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - source.limit))}>წინა</Button>
          <span className="tabular-nums">{offset + 1}–{Math.min(offset + source.limit, total)} / {total}</span>
          <Button small disabled={offset + source.limit >= total || loading} onClick={() => setOffset(offset + source.limit)}>შემდეგი</Button>
        </div>
      )}

      {open && <LeadDrawer key={open.id} lead={open} data={data} onClose={() => setOpenId('')} />}
    </div>
  );
}

function LeadDrawer({ lead, data, onClose }: { lead: Lead; data: LeadsState; onClose: () => void }) {
  const [note, setNote] = useState(lead.adminNote ?? '');
  const busy = data.busy === lead.id;
  const copy = (value: string) => navigator.clipboard.writeText(value);

  return (
    <Drawer title={lead.name} onClose={onClose}>
      <div className="space-y-5 text-sm">
        {data.error && <Alert>{data.error}</Alert>}
        <div className="flex items-center justify-between gap-3">
          <p className="font-medium">{lead.what}</p>
          <Badge tone={tones[lead.state]}>{lead.stateLabel}</Badge>
        </div>
        {lead.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={lead.image} alt={lead.what} className="h-40 w-full rounded-xl object-cover" />
        )}
        {lead.phone && (
          <div className="flex flex-wrap items-center gap-3">
            <a href={phoneHref(lead.phone)} className="text-lg font-semibold tabular-nums text-brand-500">{formatPhone(lead.phone)}</a>
            <Button small onClick={() => copy(lead.phone)}>ნომრის კოპირება</Button>
          </div>
        )}
        <dl className="space-y-3">
          {lead.details.filter(([, v]) => v).map(([label, value]) => (
            <div key={label}>
              <dt className="text-gray-500">{label}</dt>
              <dd className={`whitespace-pre-line break-words ${label === 'User ID' || label === 'ელ. ფოსტა' ? 'raw' : ''}`}>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          {lead.actions.map((a) => (
            <Button key={a.label} variant={a.label === lead.next?.label ? 'primary' : 'secondary'} disabled={busy} onClick={() => data.save(lead, a.body)}>
              {a.label}
            </Button>
          ))}
          <Button onClick={() => copy(lead.id)}>ID-ის კოპირება</Button>
        </div>
        {lead.adminNote !== undefined && (
          <div className="space-y-2">
            <label className="block text-gray-500" htmlFor="admin-note">ადმინის შენიშვნა</label>
            <textarea id="admin-note" rows={4} className={`${input} w-full`} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button disabled={busy || note === lead.adminNote} onClick={() => data.save(lead, { adminNote: note })}>
              {busy ? 'ინახება…' : 'შენიშვნის შენახვა'}
            </Button>
          </div>
        )}
      </div>
    </Drawer>
  );
}
