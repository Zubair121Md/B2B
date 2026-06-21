"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, formatPaise } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard, PageLoader } from "@/components/layout/AuthGuard";
import { Badge } from "@/components/ui/Badge";

type OrderDetail = {
  id: string;
  status: string;
  totalInPaise: number;
  createdAt: string;
  items: Array<{ quantity: number; priceInPaiseAtPurchase: number; product: { name: string; unit: string } }>;
  deliveryMarket: { name: string; city: string } | null;
  shipment: { status: string; deliveredAt: string | null } | null;
  invoice: { invoiceNumber: string } | null;
};

const STEPS = [
  { key: "placed", label: "Order Placed", statuses: ["PENDING", "PAID", "INVOICED", "CONFIRMED", "PACKED", "DISPATCHED", "DELIVERED", "FAILED", "CANCELLED"] },
  { key: "preparing", label: "Preparing", statuses: ["CONFIRMED", "PACKED", "DISPATCHED", "DELIVERED"] },
  { key: "transit", label: "On the Way", statuses: ["DISPATCHED", "DELIVERED"] },
  { key: "delivered", label: "Delivered", statuses: ["DELIVERED"] },
];

function stepState(orderStatus: string, stepIndex: number): "done" | "active" | "pending" {
  const shipmentActive = orderStatus === "DISPATCHED";
  if (stepIndex === 0) return ["PENDING", "PAID", "INVOICED"].includes(orderStatus) ? "active" : "done";
  if (stepIndex === 1) {
    if (orderStatus === "CONFIRMED" || orderStatus === "PACKED") return "active";
    if (["DISPATCHED", "DELIVERED"].includes(orderStatus)) return "done";
    return "pending";
  }
  if (stepIndex === 2) {
    if (shipmentActive) return "active";
    if (orderStatus === "DELIVERED") return "done";
    return "pending";
  }
  if (orderStatus === "DELIVERED") return "done";
  return "pending";
}

function OrderDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const orderId = params.id as string;
  const paid = searchParams.get("paid") === "1";
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void api<OrderDetail>(`/orders/${orderId}`)
      .then(setOrder)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load order"));
  }, [orderId]);

  if (error) return <p className="text-ppf-danger p-4">{error}</p>;
  if (!order) return <PageLoader />;

  return (
    <main className="ppf-container max-w-lg py-5 lg:py-8">
      <Link href="/orders" className="text-sm font-semibold text-ppf-primary">← My Orders</Link>

      {paid && (
        <div className="mt-4 rounded-2xl border border-ppf-primary-light bg-ppf-primary-light px-4 py-3 text-sm font-semibold text-ppf-primary-dark">
          Payment successful! Your order is being processed.
        </div>
      )}

      <div className="mt-4 rounded-2xl bg-gradient-to-b from-ppf-primary-light to-ppf-bg p-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ppf-primary text-white">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6 9 17l-5-5" strokeLinecap="round" /></svg>
        </div>
        <h1 className="mt-3 text-xl font-bold">Order Received!</h1>
        <p className="mt-1 text-sm text-ppf-muted">Order #{order.id.slice(0, 8).toUpperCase()}</p>
        <div className="mt-2"><Badge status={order.status} /></div>
      </div>

      <div className="ppf-card mt-5 p-5">
        <h2 className="font-bold">Order progress</h2>
        <ol className="mt-4 space-y-0">
          {STEPS.map((step, i) => {
            const state = stepState(order.status, i);
            return (
              <li key={step.key} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    state === "done" ? "bg-ppf-primary text-white" :
                    state === "active" ? "border-2 border-ppf-primary bg-ppf-primary-light text-ppf-primary" :
                    "bg-ppf-border text-ppf-muted"
                  }`}>
                    {state === "done" ? "✓" : i + 1}
                  </span>
                  {i < STEPS.length - 1 && <span className="my-1 w-0.5 flex-1 bg-ppf-border min-h-[24px]" />}
                </div>
                <div className="pb-5">
                  <p className={`font-semibold ${state === "pending" ? "text-ppf-muted" : "text-ppf-text"}`}>{step.label}</p>
                  {state === "active" && <p className="text-xs text-ppf-primary">In progress</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="ppf-card mt-4 space-y-2 p-5 text-sm">
        <h2 className="font-bold">Items</h2>
        {order.items.map((item, i) => (
          <div key={i} className="flex justify-between">
            <span>{item.product.name} × {item.quantity}</span>
            <span className="font-medium">{formatPaise(item.priceInPaiseAtPurchase * item.quantity)}</span>
          </div>
        ))}
        <div className="border-t border-ppf-border pt-2 flex justify-between font-bold">
          <span>Total</span>
          <span className="text-ppf-primary">{formatPaise(order.totalInPaise)}</span>
        </div>
      </div>

      {order.invoice && (
        <div className="ppf-card mt-4 p-4 text-sm">
          <p className="font-semibold">Invoice</p>
          <p className="text-ppf-muted">{order.invoice.invoiceNumber}</p>
        </div>
      )}
    </main>
  );
}

export default function OrderDetailPage() {
  return (
    <AuthGuard>
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <OrderDetailContent />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
