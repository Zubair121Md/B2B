"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useMarketStore } from "@/stores/market-store";
import { BellIcon, LocationIcon } from "@/components/icons";

export function HomeHeader() {
  const user = useAuthStore((s) => s.user);
  const cartCount = useCartStore((s) => s.totalItems());
  const markets = useMarketStore((s) => s.markets);
  const selectedMarketId = useMarketStore((s) => s.selectedMarketId);
  const setMarkets = useMarketStore((s) => s.setMarkets);
  const setSelectedMarketId = useMarketStore((s) => s.setSelectedMarketId);
  const selectedMarket = useMarketStore((s) => s.selectedMarket());
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const firstName = user?.companyName?.split(" ")[0] ?? "Buyer";

  useEffect(() => {
    void api<{ markets: { id: string; name: string; city: string; address: string }[] }>("/markets")
      .then((d) => setMarkets(d.markets))
      .catch(() => {});
  }, [setMarkets]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const label = selectedMarket ? `${selectedMarket.name} · ${selectedMarket.city}` : "Select market";

  return (
    <header className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="relative min-w-0" ref={menuRef}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ppf-muted">Delivering to</p>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-0.5 flex max-w-[min(100%,280px)] items-center gap-1.5 text-[15px] font-bold text-ppf-text"
          >
            <LocationIcon />
            <span className="truncate">{label}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m6 9 6 6 6-6" strokeLinecap="round" /></svg>
          </button>
          {open && markets.length > 0 && (
            <div className="absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-ppf-border bg-ppf-surface py-1 shadow-lg">
              {markets.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMarketId(m.id);
                    setOpen(false);
                  }}
                  className={`block w-full px-4 py-2.5 text-left text-sm hover:bg-ppf-primary-light ${m.id === selectedMarketId ? "font-semibold text-ppf-primary" : "text-ppf-text"}`}
                >
                  {m.name}
                  <span className="block text-xs text-ppf-muted">{m.city}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ppf-surface shadow-sm" aria-label="Notifications">
          <BellIcon />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-ppf-accent" />
        </button>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-ppf-muted">Hello, {firstName}</p>
          <h1 className="text-xl font-bold">Fresh picks for you</h1>
        </div>
        <Link href="/profile" className="flex h-11 w-11 items-center justify-center rounded-full bg-ppf-primary text-sm font-bold text-white">
          {firstName.charAt(0).toUpperCase()}
        </Link>
      </div>
    </header>
  );
}
