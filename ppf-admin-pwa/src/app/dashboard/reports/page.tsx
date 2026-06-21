"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, formatPaise } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

const TABS = [
  { id: "consolidation", label: "Consolidation", path: "/admin/reports/consolidation" },
  { id: "product-sales", label: "Product sales", path: "/admin/reports/product-sales" },
  { id: "customer", label: "Customers", path: "/admin/reports/customer" },
  { id: "market-sales", label: "Market sales", path: "/admin/reports/market-sales" },
  { id: "driver-performance", label: "Drivers", path: "/admin/reports/driver-performance" },
  { id: "order-vs-sale", label: "Order vs sale", path: "/admin/reports/order-vs-sale" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function defaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 30);
  return {
    dateFrom: start.toISOString(),
    dateTo: end.toISOString(),
  };
}

export default function AdminReportsPage() {
  const [tab, setTab] = useState<TabId>("consolidation");
  const [range, setRange] = useState(defaultRange);
  const [rows, setRows] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (range.dateFrom) p.set("dateFrom", range.dateFrom);
    if (range.dateTo) p.set("dateTo", range.dateTo);
    return p.toString();
  }, [range]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const path = TABS.find((t) => t.id === tab)!.path;
      const data = await api<unknown[]>(`${path}?${query}`);
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tab, query]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportCsv() {
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0] as object);
    const lines = [
      headers.join(","),
      ...rows.map((r) => headers.map((h) => JSON.stringify((r as Record<string, unknown>)[h] ?? "")).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ppf-${tab}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        subtitle="Analytics with 30-day default range"
        action={
          <button type="button" onClick={exportCsv} disabled={rows.length === 0} className="rounded-xl border border-admin-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
            Export CSV
          </button>
        }
      />

      <div className="admin-card flex flex-wrap gap-2 p-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === t.id ? "bg-admin-primary text-white" : "text-admin-muted hover:bg-admin-primary-light"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="admin-card grid gap-3 p-4 sm:grid-cols-2">
        <label className="text-sm">
          From
          <input
            type="date"
            className="admin-input mt-1"
            value={range.dateFrom.slice(0, 10)}
            onChange={(e) => setRange({ ...range, dateFrom: new Date(e.target.value).toISOString() })}
          />
        </label>
        <label className="text-sm">
          To
          <input
            type="date"
            className="admin-input mt-1"
            value={range.dateTo.slice(0, 10)}
            onChange={(e) => setRange({ ...range, dateTo: new Date(e.target.value + "T23:59:59").toISOString() })}
          />
        </label>
      </div>

      {error && <p className="text-sm text-admin-danger">{error}</p>}

      <div className="admin-card admin-table-wrap">
        {loading ? (
          <p className="p-6 text-sm text-admin-muted">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-admin-muted">No data for this period.</p>
        ) : (
          <ReportTable tab={tab} rows={rows} />
        )}
      </div>
    </div>
  );
}

function ReportTable({ tab, rows }: { tab: TabId; rows: unknown[] }) {
  if (tab === "consolidation") {
    const data = rows as Array<{ productName: string; sellerName: string; unit: string; totalQuantity: number; totalValueInPaise: number }>;
    return (
      <table className="admin-table">
        <thead><tr><th>Product</th><th>Seller</th><th>Unit</th><th>Qty</th><th>Value</th></tr></thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              <td className="font-medium">{r.productName}</td>
              <td>{r.sellerName}</td>
              <td>{r.unit}</td>
              <td>{r.totalQuantity}</td>
              <td className="font-semibold">{formatPaise(r.totalValueInPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (tab === "product-sales") {
    const data = rows as Array<{ productName: string; sellerName: string; totalQuantitySold: number; totalRevenueInPaise: number; orderCount: number }>;
    return (
      <table className="admin-table">
        <thead><tr><th>Product</th><th>Seller</th><th>Qty sold</th><th>Orders</th><th>Revenue</th></tr></thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              <td className="font-medium">{r.productName}</td>
              <td>{r.sellerName}</td>
              <td>{r.totalQuantitySold}</td>
              <td>{r.orderCount}</td>
              <td className="font-semibold">{formatPaise(r.totalRevenueInPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (tab === "customer") {
    const data = rows as Array<{ companyName: string; email: string; totalOrders: number; totalSpendInPaise: number; avgOrderValueInPaise: number }>;
    return (
      <table className="admin-table">
        <thead><tr><th>Company</th><th>Email</th><th>Orders</th><th>Spend</th><th>Avg</th></tr></thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              <td className="font-medium">{r.companyName}</td>
              <td className="text-admin-muted">{r.email}</td>
              <td>{r.totalOrders}</td>
              <td className="font-semibold">{formatPaise(r.totalSpendInPaise)}</td>
              <td>{formatPaise(r.avgOrderValueInPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (tab === "market-sales") {
    const data = rows as Array<{ marketName: string; city: string; totalOrders: number; totalRevenueInPaise: number }>;
    return (
      <table className="admin-table">
        <thead><tr><th>Market</th><th>City</th><th>Orders</th><th>Revenue</th></tr></thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              <td className="font-medium">{r.marketName}</td>
              <td>{r.city}</td>
              <td>{r.totalOrders}</td>
              <td className="font-semibold">{formatPaise(r.totalRevenueInPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (tab === "driver-performance") {
    const data = rows as Array<{ driverName: string; vehicleNumber: string | null; totalDeliveries: number; onTimeRate: number; failedDeliveries: number }>;
    return (
      <table className="admin-table">
        <thead><tr><th>Driver</th><th>Vehicle</th><th>Deliveries</th><th>On-time %</th><th>Failed</th></tr></thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              <td className="font-medium">{r.driverName}</td>
              <td>{r.vehicleNumber ?? "—"}</td>
              <td>{r.totalDeliveries}</td>
              <td>{r.onTimeRate}%</td>
              <td>{r.failedDeliveries}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  const data = rows as Array<{ orderId: string; buyerCompany: string; finalStatus: string; variance: boolean; createdAt: string }>;
  return (
    <table className="admin-table">
      <thead><tr><th>Order</th><th>Buyer</th><th>Status</th><th>Variance</th><th>Date</th></tr></thead>
      <tbody>
        {data.map((r) => (
          <tr key={r.orderId}>
            <td className="font-mono text-xs">{r.orderId.slice(0, 8)}…</td>
            <td>{r.buyerCompany}</td>
            <td><StatusBadge status={r.finalStatus} /></td>
            <td>{r.variance ? "Yes" : "No"}</td>
            <td className="text-admin-muted">{new Date(r.createdAt).toLocaleDateString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
