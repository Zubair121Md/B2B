"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Seller = {
  id: string;
  businessName: string;
  isVerified: boolean;
  isActive: boolean;
  user: { email: string; companyName: string; phone: string | null };
};

export default function SellersPage() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [form, setForm] = useState({
    email: "",
    password: "",
    companyName: "",
    businessName: "",
    phone: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await api<Seller[]>("/admin/sellers");
    setSellers(data);
  }, []);

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, [load]);

  async function createSeller(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/admin/sellers", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          phone: form.phone || undefined,
        }),
      });
      setForm({ email: "", password: "", companyName: "", businessName: "", phone: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create seller");
    } finally {
      setSaving(false);
    }
  }

  async function verify(id: string) {
    await api(`/admin/sellers/${id}/verify`, { method: "PATCH" });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Sellers" subtitle={`${sellers.length} farm partners`} />

      <form onSubmit={createSeller} className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <input className="admin-input" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input className="admin-input" type="password" placeholder="Password (min 8)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
        <input className="admin-input" placeholder="Company name" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} required />
        <input className="admin-input" placeholder="Business name" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} required />
        <input className="admin-input" placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <button type="submit" disabled={saving} className="rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? "Creating..." : "Add seller"}
        </button>
      </form>

      {error && <p className="text-sm text-admin-danger">{error}</p>}

      <div className="admin-card admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Business</th><th>Email</th><th>Verified</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {sellers.map((s) => (
              <tr key={s.id}>
                <td className="font-medium">{s.businessName}</td>
                <td className="text-admin-muted">{s.user.email}</td>
                <td><StatusBadge status={s.isVerified ? "DELIVERED" : "PENDING"} /></td>
                <td>
                  {!s.isVerified && (
                    <button type="button" className="text-xs font-semibold text-admin-primary" onClick={() => void verify(s.id)}>
                      Verify
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
