'use client';

import React, { useState } from 'react';
import { PageHeader, Tabs } from '@/components/panel/ui';
import Analytics from '@/components/push/Analytics';
import Composer from '@/components/push/Composer';
import LegacyTools from '@/components/push/LegacyTools';

type Tab = 'analytics' | 'send' | 'auto' | 'tools';

export default function PushNotificationsPage() {
  const [tab, setTab] = useState<Tab>('analytics');

  return (
    <div className="space-y-5">
      <PageHeader title="Push შეტყობინებები" description="რა გაიგზავნა, ვინ შემოვიდა და ვის რა გავუგზავნოთ" />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: 'analytics', label: 'ანალიტიკა' },
          { key: 'send', label: 'გაგზავნა' },
          { key: 'auto', label: 'ავტომატური' },
          { key: 'tools', label: 'ხელსაწყოები' },
        ]}
      />
      {tab === 'analytics' && <Analytics key="all" />}
      {tab === 'send' && <Composer />}
      {tab === 'auto' && <Analytics key="auto" source="auto" />}
      {tab === 'tools' && <LegacyTools />}
    </div>
  );
}
