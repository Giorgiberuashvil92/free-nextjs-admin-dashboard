'use client';

import React from 'react';
import { Drawer, panel } from '@/components/panel/ui';
import { phoneHref } from '@/components/leads/sources';
import { RISK_REASONS, riskText, type Risk } from '@/components/subscriptions/risk';
import type { Person } from '@/components/subscriptions/data';

const gel = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`;
const total = (list: Risk[]) => list.reduce((s, r) => s + (Number(r.row.planPrice) || 0), 0);

export default function RiskDrawer({ risks, people, onOpen, onClose }: { risks: Risk[]; people: Record<string, Person>; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <Drawer title={`რისკიანი: ${risks.length} გამოწერა, ${gel(total(risks))} თვეში`} onClose={onClose}>
      <div className="space-y-5 text-sm">
        <p className="text-gray-500 dark:text-gray-400">
          ვისაც ახლა ვერ ეჭრება, ან ბოლო 180 დღეში ყოველი მეოთხე ჩამოჭრა მაინც 3 ან მეტი დღით დაუგვიანდა. ეს თანხა შემოსავალში არ ითვლება.
        </p>
        {RISK_REASONS.map(({ key, label }) => {
          const list = risks.filter((r) => r.reason === key);
          if (!list.length) return null;
          return (
            <details key={key} open>
              <summary className="mb-2 cursor-pointer font-medium">{label}: {list.length} ({gel(total(list))})</summary>
              <ul className={`${panel} divide-y divide-gray-100 dark:divide-gray-800`}>
                {list.map((risk) => {
                  const person = people[risk.row.userId];
                  return (
                    <li key={risk.row._id} className="flex items-start justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <button type="button" onClick={() => onOpen(risk.row._id)} className="text-left font-medium hover:underline">{person?.name || person?.phone || risk.row.userId}</button>
                        <p className={risk.now ? 'text-error-600' : 'text-gray-500'}>{riskText(risk)}</p>
                        {person?.phone && <a href={phoneHref(person.phone.replace(/\s/g, ''))} className="tabular-nums text-brand-500">{person.phone}</a>}
                      </div>
                      <span className="shrink-0 tabular-nums">{gel(Number(risk.row.planPrice) || 0)}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
    </Drawer>
  );
}
