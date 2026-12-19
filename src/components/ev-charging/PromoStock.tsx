"use client";

import { useCallback, useEffect, useState } from "react";

type Stock = { free: number; assigned: number };

/** კოდების მარაგი: აქედან აპი თავად არიგებს პრემიუმ მომხმარებლებზე */
export default function PromoStock() {
  const [stock, setStock] = useState<Stock | null>(null);
  const [text, setText] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetch("/api/admin/ev-promo-stock", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((body) => setStock(body?.data ?? null)),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const codes = text.split(/[\s,;]+/).filter(Boolean);

  const add = async () => {
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/admin/ev-promo-stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codes, expiresAt: expiresAt || undefined }),
    });
    if (res.ok) {
      const { data } = await res.json();
      setMessage(`დაემატა ${data.added} ახალი კოდი`);
      setText("");
      await load();
    } else {
      setMessage("კოდები ვერ დაემატა");
    }
    setBusy(false);
  };

  return (
    <section className="rounded-2xl border dark:border-gray-700 p-4 bg-white dark:bg-gray-900 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h2 className="font-semibold text-gray-900 dark:text-white">კოდების მარაგი</h2>
        <span className={`text-sm ${stock && stock.free < 10 ? "text-red-600 font-semibold" : "text-emerald-600"}`}>
          თავისუფალი: {stock?.free ?? "—"}
        </span>
        <span className="text-sm text-gray-500">გაცემული: {stock?.assigned ?? "—"}</span>
      </div>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="ახალი კოდები — თითო ხაზზე ან მძიმით გამოყოფილი"
        className="w-full rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-900 p-2 font-mono text-sm"
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          ვადა
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-900 px-2 py-1"
          />
        </label>
        <button
          type="button"
          disabled={busy || codes.length === 0}
          onClick={() => void add()}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium disabled:opacity-50"
        >
          {busy ? "ემატება…" : `დამატება (${codes.length})`}
        </button>
        {message ? <span className="text-gray-600 dark:text-gray-400">{message}</span> : null}
      </div>
    </section>
  );
}
