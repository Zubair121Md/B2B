"use client";

import Link from "next/link";
import { formatPaise, formatPaiseShort } from "@/lib/api";
import { ProductPlaceholder } from "@/components/icons";
import { useCartStore } from "@/stores/cart-store";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { ArrowRightIcon } from "@/components/icons";

const FREE_DELIVERY_THRESHOLD = 250000; // ₹2500 in paise

export default function CartPage() {
  const { items, updateQuantity, removeItem } = useCartStore();
  const total = items.reduce((sum, i) => sum + i.priceInPaise * i.quantity, 0);
  const remaining = Math.max(0, FREE_DELIVERY_THRESHOLD - total);
  const progress = Math.min(100, (total / FREE_DELIVERY_THRESHOLD) * 100);

  return (
    <AuthGuard>
      <AppShell>
        <main className="ppf-container py-5 lg:max-w-3xl lg:py-8">
          <h1 className="text-[22px] font-bold">My Basket</h1>
          <p className="mt-0.5 text-sm text-ppf-muted">{items.length} item{items.length === 1 ? "" : "s"}</p>

          {items.length > 0 && (
            <div className="ppf-card mt-4 p-4">
              <p className="text-sm">
                {remaining > 0 ? (
                  <>Free delivery in <span className="font-bold text-ppf-primary">{formatPaiseShort(remaining)}</span></>
                ) : (
                  <span className="font-bold text-ppf-primary">You qualify for free delivery!</span>
                )}
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-ppf-border">
                <div className="h-full rounded-full bg-ppf-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div className="ppf-card mt-6 flex flex-col items-center px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ppf-primary-light">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#9333ea" strokeWidth="2"><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg>
              </div>
              <p className="mt-4 font-semibold">Your basket is empty</p>
              <Link href="/catalog" className="mt-6 rounded-2xl bg-ppf-primary px-6 py-3 font-bold text-white">Browse catalog</Link>
            </div>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {items.map((item) => (
                  <li key={item.productId} className="ppf-card flex gap-3 p-3 sm:p-4">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-24">
                      <ProductPlaceholder name={item.name} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex justify-between gap-2">
                        <p className="font-bold">{item.name}</p>
                        <button type="button" className="text-ppf-muted hover:text-ppf-danger" onClick={() => removeItem(item.productId)} aria-label="Remove">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" /></svg>
                        </button>
                      </div>
                      <p className="text-sm text-ppf-muted">{item.unit} pack</p>
                      <p className="mt-1 font-bold text-ppf-primary">{formatPaiseShort(item.priceInPaise)}</p>
                      <div className="mt-auto flex items-center justify-end pt-2">
                        <div className="flex items-center rounded-xl border border-ppf-border bg-ppf-bg">
                          <button type="button" className="px-3 py-2 font-bold text-ppf-primary" onClick={() => updateQuantity(item.productId, Math.max(1, item.quantity - 1))}>−</button>
                          <span className="min-w-8 text-center text-sm font-bold">{item.quantity}</span>
                          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg bg-ppf-primary text-white" onClick={() => updateQuantity(item.productId, item.quantity + 1)}>+</button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="fixed inset-x-0 bottom-[80px] z-40 px-5 lg:static lg:mt-6 lg:px-0" style={{ paddingBottom: "var(--ppf-safe-bottom)" }}>
                <div className="ppf-card mx-auto max-w-lg rounded-t-[24px] p-5 shadow-[0_-8px_32px_rgba(126,34,206,0.12)] lg:max-w-none lg:rounded-[18px]">
                  <div className="flex justify-between text-sm"><span className="text-ppf-muted">Subtotal</span><span className="font-semibold">{formatPaise(total)}</span></div>
                  <div className="mt-2 flex justify-between border-t border-ppf-border pt-3">
                    <span className="font-bold">Total</span>
                    <span className="text-xl font-extrabold">{formatPaise(total)}</span>
                  </div>
                  <Link href="/checkout" className="mt-4 flex w-full items-center justify-between rounded-2xl bg-ppf-primary px-5 py-4 font-bold text-white shadow-[0_8px_24px_rgba(147,51,234,0.35)]">
                    <span>Checkout</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20"><ArrowRightIcon /></span>
                  </Link>
                </div>
              </div>
            </>
          )}
        </main>
      </AppShell>
    </AuthGuard>
  );
}
