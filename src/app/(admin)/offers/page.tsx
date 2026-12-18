'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Tabs } from '@/components/panel/ui';
import StoreOffersTab from '@/components/offers/StoreOffersTab';
import ReminderOffersTab from '@/components/offers/ReminderOffersTab';

function Offers() {
  const router = useRouter();
  const tab = useSearchParams().get('tab') === 'reminders' ? 'reminders' : 'store';

  return (
    <div className="space-y-2">
      <Tabs
        value={tab}
        onChange={(key) => router.replace(key === 'reminders' ? '/offers?tab=reminders' : '/offers', { scroll: false })}
        items={[
          { key: 'store', label: 'შეთავაზებები' },
          { key: 'reminders', label: 'შეხსენებების შეთავაზებები' },
        ]}
      />
      {tab === 'store' ? <StoreOffersTab /> : <ReminderOffersTab />}
    </div>
  );
}

export default function OffersPage() {
  return (
    <Suspense>
      <Offers />
    </Suspense>
  );
}
