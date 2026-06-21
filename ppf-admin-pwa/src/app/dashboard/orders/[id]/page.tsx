"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api, formatPaise } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Driver = { id: string; vehicleNumber: string | null; user: { companyName: string } };
type OrderDetail = {
  id: string;
  status: string;
  totalInPaise: number;
  buyer: { companyName: string; email: string; phone: string | null };
  items: Array<{ quantity: number; priceInPaiseAtPurchase: number; product: { name: string; unit: string } }>;
  deliveryMarket: { name: string; city: string } | null;
  shipment: { id: string; status: string; driver: { user: { companyName: string } } | null } | null;
};

export default function AdminOrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [driverId, setDriverId] = useState("");
  const [paymentLink, setPaymentLink] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [orderData, driverData] = await Promise.all([
      api<OrderDetail>(`/admin/orders/${orderId}`),
      api<Driver[]>("/admin/drivers"),
    ]);
    setOrder(orderData);
    setDrivers(driverData);
    if (driverData[0]) setDriverId(driverData[0].id);
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [orderId]);

  if (error) return <p className="text-admin-danger">{error}</p>;
  if (!order) return <p className="text-admin-muted">Loading...</p>;

  return (
    <div>
      <Link href="/dashboard" className="text-sm font-medium text-admin-primary hover:underline">← Back to orders</Link>
      <PageHeader title={`Order #${order.id.slice(0, 8).toUpperCase()}`} subtitle={order.buyer.companyName} />
      {message && <p className="mb-4 text-sm font-medium text-admin-primary">{message}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="admin-card space-y-3 p-5">
          <div className="flex justify-between"><span className="text-admin-muted">Status</span><StatusBadge status={order.status} /></div>
          <div className="flex justify-between"><span className="text-admin-muted">Buyer</span><span className="font-medium">{order.buyer.email}</span></div>
          <div className="flex justify-between"><span className="text-admin-muted">Total</span><span className="font-bold text-admin-primary">{formatPaise(order.totalInPaise)}</span></div>
          <ul className="border-t border-admin-border pt-3 text-sm space-y-1">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between">
                <span>{item.product.name} × {item.quantity}</span>
                <span>{formatPaise(item.priceInPaiseAtPurchase * item.quantity)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="admin-card space-y-4 p-5">
          {["PENDING", "FAILED"].includes(order.status) && (
            <button type="button" className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white" onClick={async () => {
              const result = await api<{ paymentLinkUrl?: string }>(`/admin/orders/${orderId}/generate-payment-link`, { method: "POST" });
              if (result.paymentLinkUrl) setPaymentLink(result.paymentLinkUrl);
              setMessage("Payment link generated");
              await load();
            }}>
              Generate payment link
            </button>
          )}
          {paymentLink && <p className="break-all text-xs"><a href={paymentLink} className="text-admin-primary underline" target="_blank" rel="noreferrer">{paymentLink}</a></p>}

          {order.status === "PACKED" && (
            <div className="space-y-2">
              <select className="admin-input" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.user.companyName} — {d.vehicleNumber}</option>)}
              </select>
              <button type="button" className="w-full rounded-xl bg-admin-primary py-2.5 text-sm font-semibold text-white" onClick={async () => {
                await api(`/admin/orders/${orderId}/assign-driver`, { method: "POST", body: JSON.stringify({ driverId }) });
                setMessage("Driver assigned");
                await load();
              }}>Dispatch driver</button>
            </div>
          )}

          {order.shipment && (
            <div className="border-t border-admin-border pt-3 space-y-2">
              <p className="text-sm font-semibold">Shipment: <StatusBadge status={order.shipment.status} /></p>
              <div className="flex flex-wrap gap-1.5">
                {order.shipment.status === "ASSIGNED" && (
                  <button type="button" className="rounded-lg bg-blue-100 px-2 py-1 text-xs font-semibold" onClick={async () => {
                    await api(`/admin/shipments/${order.shipment!.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "PICKED_UP" }) });
                    await load();
                  }}>Picked up</button>
                )}
                {order.shipment.status === "PICKED_UP" && (
                  <button type="button" className="rounded-lg bg-blue-100 px-2 py-1 text-xs font-semibold" onClick={async () => {
                    await api(`/admin/shipments/${order.shipment!.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "IN_TRANSIT" }) });
                    await load();
                  }}>In transit</button>
                )}
                {["ASSIGNED", "PICKED_UP", "IN_TRANSIT"].includes(order.shipment.status) && (
                  <button type="button" className="rounded-lg bg-emerald-100 px-2 py-1 text-xs font-semibold" onClick={async () => {
                    await api(`/admin/shipments/${order.shipment!.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "DELIVERED" }) });
                    await load();
                  }}>Delivered</button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
