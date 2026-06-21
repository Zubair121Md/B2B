"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Shipment = {
  id: string;
  status: string;
  order: { id: string; buyer: { companyName: string } };
  driver: { user: { companyName: string } } | null;
};

export default function ShipmentsPage() {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const q = statusFilter ? `?status=${statusFilter}` : "";
    void api<{ shipments: Shipment[] }>(`/admin/shipments${q}`)
      .then((d) => setShipments(d.shipments))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [statusFilter]);

  return (
    <div>
      <PageHeader title="Shipments" subtitle="Track delivery status" />
      <select className="admin-input mb-4 max-w-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
        <option value="">All statuses</option>
        {["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "FAILED_DELIVERY"].map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
      {error && <p className="mb-4 text-sm text-admin-danger">{error}</p>}
      <div className="admin-card admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Order</th><th>Buyer</th><th>Driver</th><th>Status</th></tr></thead>
          <tbody>
            {shipments.map((s) => (
              <tr key={s.id}>
                <td className="font-mono text-xs">{s.order.id.slice(0, 8)}…</td>
                <td>{s.order.buyer.companyName}</td>
                <td>{s.driver?.user.companyName ?? "—"}</td>
                <td><StatusBadge status={s.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
