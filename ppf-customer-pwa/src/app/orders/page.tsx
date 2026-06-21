"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, formatPaise } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { Badge } from "@/components/ui/Badge";
import { PageLoader } from "@/components/layout/AuthGuard";

type OrderRow = {
  id: string;
  status: string;
  totalInPaise: number;
  createdAt: string;
  items: Array<{ quantity: number; product: { name: string } }>;
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void api<{ orders: OrderRow[] }>("/orders")
      .then((d) => setOrders(d.orders))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load orders"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AuthGuard>
      <AppShell>
        <main className="ppf-container py-5 lg:py-8">
          <h1 className="text-xl font-bold sm:text-2xl">My Orders</h1>
          <p className="mt-1 text-sm text-ppf-muted">Track your wholesale purchases</p>

          {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {loading ? (
            <div className="mt-8"><PageLoader /></div>
          ) : orders.length === 0 ? (
            <div className="ppf-card mt-6 flex flex-col items-center px-6 py-14 text-center">
              <span className="text-5xl">📦</span>
              <p className="mt-4 font-semibold">No orders yet</p>
              <Link href="/catalog" className="mt-4 text-sm font-semibold text-ppf-primary hover:underline">Start shopping</Link>
            </div>
          ) : (
            <ul className="mt-5 space-y-3">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="ppf-card block p-4 transition-shadow hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ppf-text">Order #{o.id.slice(0, 8).toUpperCase()}</p>
                        <p className="mt-0.5 text-xs text-ppf-muted">{new Date(o.createdAt).toLocaleString()}</p>
                      </div>
                      <Badge status={o.status} />
                    </div>
                    <p className="mt-2 text-sm text-ppf-muted line-clamp-1">
                      {o.items.map((i) => `${i.product.name} ×${i.quantity}`).join(", ")}
                    </p>
                    <p className="mt-2 text-lg font-bold text-ppf-primary">{formatPaise(o.totalInPaise)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </main>
      </AppShell>
    </AuthGuard>
  );
}
