"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, formatPaise } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Order = {
  id: string;
  status: string;
  totalInPaise: number;
  createdAt: string;
  buyer: { companyName: string; email: string };
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      const data = await api<{ orders: Order[] }>(`/admin/orders${q}`);
      setOrders(data.orders);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [statusFilter]);

  async function updateStatus(id: string, status: string) {
    await api(`/admin/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    await load();
  }

  const pending = orders.filter((o) => o.status === "PENDING").length;
  const active = orders.filter((o) => ["PAID", "CONFIRMED", "PACKED", "DISPATCHED"].includes(o.status)).length;

  return (
    <div>
      <PageHeader title="Orders" subtitle="Manage buyer orders and fulfillment" />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total shown" value={orders.length} />
        <StatCard label="Pending payment" value={pending} />
        <StatCard label="In progress" value={active} />
        <StatCard label="Delivered" value={orders.filter((o) => o.status === "DELIVERED").length} />
      </div>

      <div className="mb-4">
        <select className="admin-input max-w-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {["PENDING", "PAID", "CONFIRMED", "PACKED", "DISPATCHED", "DELIVERED", "CANCELLED", "INVOICED"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="admin-card admin-table-wrap">
        {loading ? (
          <p className="p-6 text-sm text-admin-muted">Loading orders...</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Buyer</th>
                <th>Status</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <p className="font-medium">{o.buyer.companyName}</p>
                    <p className="text-xs text-admin-muted">{o.buyer.email}</p>
                  </td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="font-semibold">{formatPaise(o.totalInPaise)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <Link href={`/dashboard/orders/${o.id}`} className="rounded-lg bg-admin-primary-light px-2.5 py-1 text-xs font-semibold text-admin-primary hover:bg-[#d4eddf]">
                        Details
                      </Link>
                      {o.status === "PENDING" && (
                        <button type="button" className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800" onClick={() => void updateStatus(o.id, "PAID")}>
                          Mark paid
                        </button>
                      )}
                      {o.status === "PAID" && (
                        <button type="button" className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800" onClick={() => void updateStatus(o.id, "CONFIRMED")}>
                          Confirm
                        </button>
                      )}
                      {o.status === "CONFIRMED" && (
                        <button type="button" className="rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800" onClick={() => void updateStatus(o.id, "PACKED")}>
                          Packed
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
