'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader, Stats, Tabs } from '@/components/panel/ui';
import LeadList from '@/components/leads/LeadList';
import ExclusiveExport from '@/components/leads/ExclusiveExport';
import CarfaxTab from '@/components/leads/CarfaxTab';
import CashbackTab from '@/components/leads/CashbackTab';
import { sources } from '@/components/leads/sources';
import { useLeads, type LeadsState } from '@/components/leads/useLeads';

const labels = {
  delivery: 'მიტანა',
  parts: 'ნაწილები',
  insurance: 'დაზღვევა',
  auto1: 'Auto1',
  exclusive: 'საწვავის შეთავაზება',
  carfax: 'CarFAX',
  cashback: 'ქეშბექი',
};
type Tab = keyof typeof labels;

function Leads() {
  const router = useRouter();
  const requested = useSearchParams().get('tab');
  const tab: Tab = requested && requested in labels ? (requested as Tab) : 'delivery';

  const lists: Partial<Record<Tab, LeadsState>> = {
    delivery: useLeads(sources.delivery),
    parts: useLeads(sources.parts),
    insurance: useLeads(sources.insurance),
    auto1: useLeads(sources.auto1),
    exclusive: useLeads(sources.exclusive),
  };

  /** Number of untouched requests; hidden when only part of the list is loaded. */
  const waiting = (key: Tab) => {
    const list = lists[key];
    if (!list || list.total > list.leads.length) return 0;
    return list.leads.filter((l) => l.state === 'new').length;
  };

  const list = lists[tab];
  const stats = tab === 'exclusive' ? list?.stats : undefined;

  return (
    <div className="space-y-5">
      <PageHeader title="კლიენტების მოთხოვნები" description="აპიდან შემოსული ყველა განაცხადი ერთ ადგილას. დეტალებისთვის დააჭირე სტრიქონს." />
      <Tabs
        value={tab}
        onChange={(key) => router.replace(`/leads?tab=${key}`, { scroll: false })}
        items={(Object.keys(labels) as Tab[]).map((key) => ({ key, label: waiting(key) ? `${labels[key]} (${waiting(key)})` : labels[key] }))}
      />
      {stats && (
        <Stats
          items={[
            { label: 'დღეს (უნიკალური)', value: stats.uniqueUsersToday },
            { label: 'გუშინ', value: stats.uniqueUsersYesterday },
            { label: 'სულ', value: stats.uniqueUsersAllTime },
          ]}
        />
      )}
      {list ? (
        <LeadList key={tab} data={list}>
          {tab === 'exclusive' && <ExclusiveExport onError={list.setError} />}
        </LeadList>
      ) : tab === 'carfax' ? (
        <CarfaxTab />
      ) : (
        <CashbackTab />
      )}
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense>
      <Leads />
    </Suspense>
  );
}
