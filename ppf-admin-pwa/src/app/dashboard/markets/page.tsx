"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";

type Market = {
  id: string;
  name: string;
  address: string;
  city: string;
  isActive: boolean;
};

export default function MarketsPage() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [form, setForm] = useState({ name: "", address: "", city: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await api<Market[]>("/admin/markets");
    setMarkets(data);
  }, []);

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, [load]);

  async function createMarket(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/admin/markets", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", address: "", city: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create market");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(m: Market) {
    await api(`/admin/markets/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !m.isActive }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Markets" subtitle={`${markets.length} delivery markets`} />

      <form onSubmit={createMarket} className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input className="admin-input" placeholder="Market name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="admin-input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
        <input className="admin-input" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
        <button type="submit" disabled={saving} className="rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? "Adding..." : "Add market"}
        </button>
      </form>

      {error && <p className="text-sm text-admin-danger">{error}</p>}

      <div className="admin-card admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Name</th><th>City</th><th>Address</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {markets.map((m) => (
              <tr key={m.id}>
                <td className="font-medium">{m.name}</td>
                <td>{m.city}</td>
                <td className="text-admin-muted">{m.address}</td>
                <td>{m.isActive ? "Active" : "Inactive"}</td>
                <td>
                  <button type="button" className="text-xs font-semibold text-admin-primary" onClick={() => void toggleActive(m)}>
                    {m.isActive ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
