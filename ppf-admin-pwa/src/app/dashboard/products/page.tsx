"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatPaise } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Seller = { id: string; businessName: string };
type Product = {
  id: string;
  name: string;
  sku: string;
  priceInPaise: number;
  unit: string;
  stock: number;
  isActive: boolean;
  seller: { businessName: string };
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [form, setForm] = useState({
    sellerId: "",
    name: "",
    sku: "",
    priceInPaise: "",
    unit: "kg",
    stock: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [productData, sellerData] = await Promise.all([
      api<Product[]>("/admin/products"),
      api<Array<{ id: string; businessName: string }>>("/admin/sellers"),
    ]);
    setProducts(productData);
    setSellers(sellerData);
  }, []);

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, [load]);

  async function createProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/admin/products", {
        method: "POST",
        body: JSON.stringify({
          sellerId: form.sellerId,
          name: form.name,
          sku: form.sku,
          unit: form.unit,
          stock: Number(form.stock),
          priceInPaise: Math.round(Number(form.priceInPaise) * 100),
          description: form.description || undefined,
        }),
      });
      setForm((f) => ({ ...f, name: "", sku: "", priceInPaise: "", stock: "", description: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create product");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: Product) {
    await api(`/admin/products/${p.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Products" subtitle={`${products.length} products in catalog`} />

      <form onSubmit={createProduct} className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <select className="admin-input" value={form.sellerId} onChange={(e) => setForm({ ...form, sellerId: e.target.value })} required>
          <option value="">Seller</option>
          {sellers.map((s) => <option key={s.id} value={s.id}>{s.businessName}</option>)}
        </select>
        <input className="admin-input" placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="admin-input" placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
        <input className="admin-input" placeholder="Unit (kg, box)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required />
        <input className="admin-input" type="number" step="0.01" min="0.01" placeholder="Price (₹)" value={form.priceInPaise} onChange={(e) => setForm({ ...form, priceInPaise: e.target.value })} required />
        <input className="admin-input" type="number" min="0" placeholder="Stock" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} required />
        <input className="admin-input sm:col-span-2" placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <button type="submit" disabled={saving} className="rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? "Adding..." : "Add product"}
        </button>
      </form>

      {error && <p className="text-sm text-admin-danger">{error}</p>}

      <div className="admin-card admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Name</th><th>SKU</th><th>Seller</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td className="font-medium">{p.name}</td>
                <td className="text-admin-muted">{p.sku}</td>
                <td>{p.seller.businessName}</td>
                <td className="font-semibold">{formatPaise(p.priceInPaise)}</td>
                <td>{p.stock} {p.unit}</td>
                <td><StatusBadge status={p.isActive ? "DELIVERED" : "CANCELLED"} /></td>
                <td>
                  <button type="button" className="text-xs font-semibold text-admin-primary" onClick={() => void toggleActive(p)}>
                    {p.isActive ? "Deactivate" : "Activate"}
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
