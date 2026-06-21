"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, formatPaise } from "@/lib/api";
import { useCartStore } from "@/stores/cart-store";
import { useAuthStore } from "@/stores/auth-store";
import { useMarketStore } from "@/stores/market-store";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { ArrowRightIcon, LocationIcon } from "@/components/icons";

type Market = { id: string; name: string; city: string; address: string };
type CreateOrderResponse = {
  orderId: string;
  razorpayOrderId: string | null;
  amountInPaise: number;
  razorpayKeyId: string | null;
};

declare global {
  interface Window { Razorpay?: new (options: object) => { open: () => void }; }
}

function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) { resolve(); return; }
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load Razorpay"));
    document.body.appendChild(s);
  });
}

export default function CheckoutPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { items, clearCart } = useCartStore();
  const idempotencyKey = useRef(crypto.randomUUID());
  const [markets, setMarketsLocal] = useState<Market[]>([]);
  const marketId = useMarketStore((s) => s.selectedMarketId) ?? "";
  const setSelectedMarketId = useMarketStore((s) => s.setSelectedMarketId);
  const setMarketsStore = useMarketStore((s) => s.setMarkets);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void api<{ markets: Market[] }>("/markets").then((d) => {
      setMarketsLocal(d.markets);
      setMarketsStore(d.markets);
    }).catch(() => {});
  }, [setMarketsStore]);

  const total = items.reduce((sum, i) => sum + i.priceInPaise * i.quantity, 0);
  const selectedMarket = markets.find((m) => m.id === marketId);

  async function pollOrderStatus(orderId: string): Promise<string> {
    for (let i = 0; i < 15; i++) {
      const data = await api<{ status: string }>(`/orders/${orderId}/status`);
      if (data.status === "PAID") return "PAID";
      if (data.status === "FAILED") return "FAILED";
      await new Promise((r) => setTimeout(r, 2000));
    }
    return "PENDING";
  }

  async function placeOrder() {
    if (items.length === 0) { setError("Cart is empty"); return; }
    setLoading(true);
    setError("");
    try {
      const order = await api<CreateOrderResponse>("/orders/create-order", {
        method: "POST",
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          idempotencyKey: idempotencyKey.current,
          deliveryMarketId: marketId || undefined,
        }),
      });

      if (!order.razorpayOrderId || !order.razorpayKeyId) {
        clearCart();
        router.push(`/orders/${order.orderId}`);
        return;
      }

      await loadRazorpayScript();
      await new Promise<void>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: order.razorpayKeyId,
          amount: order.amountInPaise,
          currency: "INR",
          name: "Purple Patch Farms",
          order_id: order.razorpayOrderId,
          handler: () => resolve(),
          modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
        });
        rzp.open();
      });

      const finalStatus = await pollOrderStatus(order.orderId);
      if (finalStatus === "PAID") {
        clearCart();
        router.push(`/orders/${order.orderId}?paid=1`);
      } else {
        router.push(`/orders/${order.orderId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthGuard>
      <AppShell>
        <main className="ppf-container max-w-lg py-5 lg:max-w-2xl lg:py-8">
          <Link href="/cart" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ppf-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" /></svg>
            Back
          </Link>
          <h1 className="text-[22px] font-bold">Checkout</h1>

          <section className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wide text-ppf-muted">Delivery address</p>
            </div>
            <div className="ppf-card flex gap-3 p-4">
              <LocationIcon />
              <div>
                <p className="font-bold">{user?.companyName ?? "Business"}</p>
                <p className="mt-0.5 text-sm text-ppf-muted">
                  {selectedMarket ? `${selectedMarket.name}, ${selectedMarket.city}` : "Select delivery market below"}
                </p>
              </div>
            </div>
          </section>

          <section className="mt-5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ppf-muted">Delivery market</p>
            <select className="ppf-input" value={marketId} onChange={(e) => setSelectedMarketId(e.target.value || null)}>
              <option value="">Select market</option>
              {markets.map((m) => (
                <option key={m.id} value={m.id}>{m.name} — {m.city}</option>
              ))}
            </select>
          </section>

          <section className="mt-5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ppf-muted">Summary</p>
            <div className="ppf-card space-y-2 p-4 text-sm">
              {items.map((i) => (
                <div key={i.productId} className="flex justify-between">
                  <span>{i.name} × {i.quantity}</span>
                  <span className="font-medium">{formatPaise(i.priceInPaise * i.quantity)}</span>
                </div>
              ))}
              <div className="border-t border-ppf-border pt-2 flex justify-between">
                <span className="text-ppf-muted">Delivery fee</span>
                <span className="font-medium">{total >= 250000 ? "₹0.00" : "₹50.00"}</span>
              </div>
              <div className="flex justify-between pt-1 text-base font-bold">
                <span>Total</span>
                <span className="text-ppf-primary">{formatPaise(total + (total >= 250000 ? 0 : 5000))}</span>
              </div>
            </div>
          </section>

          {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          <button
            type="button"
            disabled={loading || items.length === 0}
            onClick={() => void placeOrder()}
            className="mt-6 flex w-full items-center justify-between rounded-2xl bg-ppf-primary px-5 py-4 font-bold text-white shadow-[0_8px_24px_rgba(147,51,234,0.35)] disabled:opacity-60"
          >
            <span>Total: {formatPaise(total + (total >= 250000 ? 0 : 5000))}</span>
            <span className="flex items-center gap-2">
              {loading ? "Processing..." : "Place Order"}
              {!loading && <ArrowRightIcon />}
            </span>
          </button>
        </main>
      </AppShell>
    </AuthGuard>
  );
}
