"use client";
import React, { useState, useEffect, useCallback } from "react";
import { apiGetJson, apiPost, apiPatch, apiDelete } from "@/lib/api";
import { Alert, Button, Drawer, input, PageHeader, panel } from "@/components/panel/ui";

type CarBrand = {
  _id?: string;
  id?: string;
  name: string;
  models?: string[];
  createdAt?: string;
  updatedAt?: string;
};

type BrandListItem = {
  name: string;
  models: string[];
};

export default function CarBrandsPage() {
  const [brands, setBrands] = useState<CarBrand[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingBrand, setEditingBrand] = useState<CarBrand | null>(null);
  const [form, setForm] = useState<{ name: string }>({ name: "" });
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [newModelName, setNewModelName] = useState<Record<string, string>>({});
  const [editingModel, setEditingModel] = useState<{ brandId: string; oldName: string; newName: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiGetJson<any>("/car-brands");
      
      
      // Handle different response formats:
      // 1. Array of brands
      // 2. Object with success and data array
      // 3. Object with data array
      // 4. Single brand object (wrap in array)
      let data: CarBrand[] = [];
      
      if (Array.isArray(res)) {
        data = res;
      } else if (res && typeof res === 'object') {
        // Check if it's a single brand object (has _id or id and name)
        if (('_id' in res || 'id' in res) && 'name' in res) {
          // Single brand object - wrap in array
          data = [res];
        } else if ('data' in res && Array.isArray(res.data)) {
          // Object with data array
          data = res.data;
        } else if ('success' in res && res.success && 'data' in res && Array.isArray(res.data)) {
          // Object with success and data array
          data = res.data;
        }
      }
      
      
      setBrands(
        (data || []).map((b) => ({
          ...b,
          id: b.id || b._id,
        }))
      );
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
      setBrands([]);
      console.error("Error loading car brands:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      setError("გთხოვთ შეიყვანოთ ბრენდის სახელი");
      return;
    }

    setLoading(true);
    setError("");

    try {
      if (editingBrand) {
        const brandId = editingBrand.id || editingBrand._id;
        if (!brandId) {
          setError("ბრენდის ID არ მოიძებნა");
          return;
        }
        await apiPatch(`/car-brands/${brandId}`, { name: form.name.trim() });
      } else {
        await apiPost("/car-brands", { name: form.name.trim() });
      }

      setShowForm(false);
      setEditingBrand(null);
      setForm({ name: "" });
      await load();
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (brand: CarBrand) => {
    setEditingBrand(brand);
    setForm({ name: brand.name });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("ნამდვილად გსურთ ამ ბრენდის წაშლა?")) return;

    setLoading(true);
    setError("");
    try {
      await apiDelete(`/car-brands/${id}`);
      await load();
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddModel = async (brandId: string) => {
    const modelName = newModelName[brandId]?.trim();
    if (!modelName) {
      setError("გთხოვთ შეიყვანოთ მოდელის სახელი");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await apiPost(`/car-brands/${brandId}/models`, { name: modelName });
      setNewModelName({ ...newModelName, [brandId]: "" });
      await load();
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteModel = async (brandId: string, modelName: string) => {
    if (!confirm(`ნამდვილად გსურთ "${modelName}" მოდელის წაშლა?`)) return;

    setLoading(true);
    setError("");
    try {
      await apiDelete(`/car-brands/${brandId}/models/${encodeURIComponent(modelName)}`);
      await load();
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditModel = (brandId: string, modelName: string) => {
    setEditingModel({ brandId, oldName: modelName, newName: modelName });
  };

  const handleSaveModelEdit = async () => {
    if (!editingModel || !editingModel.newName.trim()) {
      setError("გთხოვთ შეიყვანოთ მოდელის სახელი");
      return;
    }

    setLoading(true);
    setError("");
    try {
      // წავშალოთ ძველი და დავამატოთ ახალი
      await apiDelete(`/car-brands/${editingModel.brandId}/models/${encodeURIComponent(editingModel.oldName)}`);
      await apiPost(`/car-brands/${editingModel.brandId}/models`, { name: editingModel.newName.trim() });
      setEditingModel(null);
      await load();
    } catch (e: unknown) {
      const message =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Request failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const idOf = (b: CarBrand) => b.id || b._id || "";
  const q = search.trim().toLowerCase();
  const visible = brands
    .filter((b) => !q || b.name.toLowerCase().includes(q) || b.models?.some((m) => m.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const current = brands.find((b) => idOf(b) === selectedId) ?? visible[0];
  const currentId = current ? idOf(current) : "";
  const closeForm = () => {
    setShowForm(false);
    setEditingBrand(null);
    setForm({ name: "" });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="ბრენდები და მოდელები" description={`${brands.length} ბრენდი, ${brands.reduce((n, b) => n + (b.models?.length || 0), 0)} მოდელი. ეს სია ჩანს აპში მანქანის არჩევისას`}>
        <Button variant="primary" onClick={() => { closeForm(); setShowForm(true); }}>+ ახალი ბრენდი</Button>
      </PageHeader>
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className={`${panel} p-3`}>
          <input aria-label="ძებნა" value={search} onChange={(e) => { setSearch(e.target.value); setSelectedId(""); }} placeholder="ბრენდი ან მოდელი" className={`${input} mb-2 w-full`} />
          <ul className="max-h-[65vh] overflow-y-auto">
            {visible.map((b) => (
              <li key={idOf(b)}>
                <button type="button" onClick={() => setSelectedId(idOf(b))} aria-current={idOf(b) === currentId} className={`flex w-full justify-between rounded-lg px-3 py-2 text-left text-sm ${idOf(b) === currentId ? "bg-brand-50 font-medium text-brand-600 dark:bg-brand-500/15" : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"}`}>
                  <span>{b.name}</span>
                  <span className="tabular-nums text-gray-400">{b.models?.length || 0}</span>
                </button>
              </li>
            ))}
            {!visible.length && <li className="p-3 text-sm text-gray-500">{loading ? "იტვირთება..." : "ვერ მოიძებნა"}</li>}
          </ul>
        </div>

        {current && (
          <div className={`${panel} space-y-4 p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{current.name}</h2>
              <div className="flex gap-2">
                <Button small onClick={() => handleEdit(current)}>სახელის შეცვლა</Button>
                <Button small variant="danger" onClick={() => handleDelete(currentId)}>ბრენდის წაშლა</Button>
              </div>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => { e.preventDefault(); handleAddModel(currentId); }}
            >
              <input aria-label="ახალი მოდელი" value={newModelName[currentId] || ""} onChange={(e) => setNewModelName({ ...newModelName, [currentId]: e.target.value })} placeholder="ახალი მოდელი" className={`${input} flex-1`} />
              <Button type="submit" variant="primary" disabled={loading}>დამატება</Button>
            </form>
            <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
              {(current.models || []).map((model) => (
                <li key={model} className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 dark:border-gray-800 dark:text-white/90">
                  {editingModel?.brandId === currentId && editingModel.oldName === model ? (
                    <>
                      <input autoFocus aria-label="მოდელის სახელი" value={editingModel.newName} onChange={(e) => setEditingModel({ ...editingModel, newName: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") handleSaveModelEdit(); if (e.key === "Escape") setEditingModel(null); }} className={`${input} min-w-0 flex-1 py-1`} />
                      <Button small variant="primary" onClick={handleSaveModelEdit}>შენახვა</Button>
                    </>
                  ) : (
                    <>
                      <span>{model}</span>
                      <span className="flex gap-1">
                        <Button small onClick={() => handleEditModel(currentId, model)}>შეცვლა</Button>
                        <Button small variant="danger" onClick={() => handleDeleteModel(currentId, model)}>წაშლა</Button>
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {!current.models?.length && <p className="text-sm text-gray-500">მოდელები ჯერ არ არის დამატებული</p>}
          </div>
        )}
      </div>

      {showForm && (
        <Drawer title={editingBrand ? "ბრენდის სახელი" : "ახალი ბრენდი"} onClose={closeForm}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input autoFocus required aria-label="ბრენდის სახელი" value={form.name} onChange={(e) => setForm({ name: e.target.value })} placeholder="Toyota" className={`${input} w-full`} />
            <Button type="submit" variant="primary" disabled={loading}>{loading ? "ინახება..." : "შენახვა"}</Button>
          </form>
        </Drawer>
      )}
    </div>
  );
}
