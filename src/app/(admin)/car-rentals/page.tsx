"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Button, input, PageHeader, panel, Stats, Table } from "@/components/panel/ui";

type CarRental = {
  _id?: string;
  id?: string;
  brand?: string;
  model?: string;
  year?: number;
  category?: string;
  pricePerDay?: number;
  pricePerWeek?: number;
  pricePerMonth?: number;
  images?: string[];
  transmission?: string;
  fuelType?: string;
  seats?: number;
  location?: string;
  available?: boolean;
  rating?: number;
  reviews?: number;
  totalBookings?: number;
  views?: number;
};

const BACKEND_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "https://marte-backend-production-90ea2225.up.railway.app";
const API_BASE = typeof window !== 'undefined' && window.location.hostname === 'localhost' 
  ? '/api/proxy' 
  : BACKEND_URL;

export default function CarRentalsPage() {
  const [items, setItems] = useState<CarRental[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);

  // დინამიური კატეგორიები
  const categories = ["all", ...availableCategories];

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        // ჩატვირთე filters
        const filtersRes = await fetch(`${API_BASE}/car-rental/filters`, {
          cache: "no-store",
        });
        if (filtersRes.ok) {
          const filtersData = await filtersRes.json();
          setAvailableCategories(filtersData.categories || []);
        }

        // ჩატვირთე მანქანები
        const res = await fetch(`${API_BASE}/car-rental?limit=100&sortBy=date&order=desc&t=${Date.now()}`, {
          cache: "no-store",
          headers: { 'Cache-Control': 'no-cache' },
        });
        const data = await res.json();
        const list: CarRental[] = Array.isArray(data) ? data : data?.data || [];
        setItems(list);
      } catch (err) {
        console.error('Error loading car rentals:', err);
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    load();
    
    const onFocus = () => load();
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocus);
      }
    };
  }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm('დარწმუნებული ხართ რომ გსურთ წაშლა?')) return;
    
    try {
      const res = await fetch(`${API_BASE}/car-rental/${id}`, {
        method: 'DELETE',
      });
      
      if (res.ok) {
        setItems(items.filter(c => (c._id || c.id) !== id));
        alert('მანქანა წარმატებით წაიშალა');
      } else {
        alert('წაშლა ვერ მოხერხდა');
      }
    } catch (err) {
      console.error('Error deleting:', err);
      alert('წაშლა ვერ მოხერხდა');
    }
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    let result = items;
    
    // Filter by search term
    if (term) {
      result = result.filter((c) => 
        [c.brand, c.model, String(c.year), c.location, c.category].some(
          (v: string | number | undefined) => v?.toString().toLowerCase().includes(term)
        )
      );
    }
    
    // Filter by category
    if (categoryFilter !== "all") {
      result = result.filter(c => c.category === categoryFilter);
    }
    
    return result;
  }, [q, items, categoryFilter]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      available: items.filter(c => c.available).length,
      totalBookings: items.reduce((sum, c) => sum + (c.totalBookings || 0), 0),
      avgPrice: items.length > 0 
        ? Math.round(items.reduce((sum, c) => sum + (c.pricePerDay || 0), 0) / items.length)
        : 0,
    };
  }, [items]);

  return (
    <div className="space-y-6">
      <PageHeader title="გაქირავება" description="მანქანები, რომლებიც აპში ქირავდება">
        <Link href="/car-rentals/new" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">+ მანქანის დამატება</Link>
      </PageHeader>

      <Stats
        items={[
          { label: "მანქანა", value: stats.total, note: `თავისუფალი ${stats.available}` },
          { label: "ჯავშანი", value: stats.totalBookings },
          { label: "საშუალო ფასი დღეში", value: `${stats.avgPrice} ₾` },
          { label: "ნახვა", value: items.reduce((sum, c) => sum + (c.views || 0), 0) },
        ]}
      />

      <div className={panel}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <input aria-label="ძებნა" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ბრენდი, მოდელი, ქალაქი" className={`${input} min-w-64 flex-1`} />
          {categories.map((cat) => (
            <Button key={cat} small variant={categoryFilter === cat ? "primary" : "secondary"} onClick={() => setCategoryFilter(cat)}>
              {cat === "all" ? "ყველა" : cat}
            </Button>
          ))}
        </div>
        <Table head={["მანქანა", "კატეგორია", "მდებარეობა", "ფასი დღეში", "ჯავშანი", "სტატუსი", ""]} empty={loading ? "იტვირთება..." : !filtered.length ? "მანქანები ვერ მოიძებნა" : undefined}>
          {filtered.map((car) => {
            const carId = car._id || car.id;
            return (
              <tr key={carId}>
                <td>
                  <div className="flex items-center gap-3">
                    {car.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={car.images[0]} alt="" className="h-12 w-16 rounded-lg object-cover" />
                    ) : (
                      <div className="h-12 w-16 rounded-lg bg-gray-100 dark:bg-white/10" />
                    )}
                    <div>
                      <div className="font-medium">{car.brand} {car.model}</div>
                      <div className="text-xs text-gray-500">{[car.year, car.transmission, car.fuelType].filter(Boolean).join(", ")}</div>
                    </div>
                  </div>
                </td>
                <td>{car.category || "—"}</td>
                <td>{car.location || "—"}</td>
                <td className="tabular-nums">{car.pricePerDay} ₾</td>
                <td className="tabular-nums">{car.totalBookings || 0}</td>
                <td><Badge tone={car.available ? "green" : "red"}>{car.available ? "თავისუფალი" : "დაკავებული"}</Badge></td>
                <td>
                  <div className="flex justify-end gap-2 whitespace-nowrap">
                    <Link href={`/car-rentals/${carId}`} className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-medium dark:border-gray-700">რედაქტირება</Link>
                    <Button small variant="danger" onClick={() => carId && handleDelete(carId)}>წაშლა</Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </div>
    </div>
  );
}
