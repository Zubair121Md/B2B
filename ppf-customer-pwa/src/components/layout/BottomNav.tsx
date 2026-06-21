"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCartStore } from "@/stores/cart-store";

const tabs = [
  { href: "/catalog", label: "Home", icon: HomeIcon },
  { href: "/orders", label: "Orders", icon: OrdersIcon },
  { href: "/profile", label: "Account", icon: ProfileIcon },
];

export function BottomNav() {
  const pathname = usePathname();
  const cartCount = useCartStore((s) => s.totalItems());

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-50 bg-ppf-surface/98 backdrop-blur-lg lg:hidden"
      style={{ paddingBottom: "var(--ppf-safe-bottom)" }}
    >
      <div className="relative mx-auto flex h-[80px] max-w-lg items-end justify-around px-4 pb-2">
        {tabs.slice(0, 2).map((tab) => (
          <NavItem key={tab.href} tab={tab} active={pathname === tab.href || (tab.href === "/catalog" && pathname === "/")} />
        ))}

        <Link
          href="/cart"
          className="relative -top-5 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-ppf-primary text-white shadow-[0_8px_28px_rgba(147,51,234,0.5)]"
          aria-label="Cart"
        >
          <CartIcon />
          {cartCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ppf-accent px-1 text-[10px] font-bold text-white">
              {cartCount > 9 ? "9+" : cartCount}
            </span>
          )}
        </Link>

        {tabs.slice(2).map((tab) => (
          <NavItem key={tab.href} tab={tab} active={pathname.startsWith(tab.href)} />
        ))}
      </div>
    </nav>
  );
}

function NavItem({ tab, active }: { tab: typeof tabs[0]; active: boolean }) {
  const Icon = tab.icon;
  return (
    <Link href={tab.href} className={`flex flex-1 flex-col items-center gap-1 pb-1 ${active ? "text-ppf-primary" : "text-ppf-muted"}`}>
      <Icon active={active} />
      <span className="text-[10px] font-semibold">{tab.label}</span>
    </Link>
  );
}

function HomeIcon({ active }: { active: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth={active ? 0 : 1.8}>
      {active ? <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" /> : <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" strokeLinecap="round" /><polyline points="9 22 9 12 15 12 15 22" strokeLinecap="round" /></>}
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" strokeLinecap="round" />
    </svg>
  );
}

function OrdersIcon({ active }: { active: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" strokeLinecap="round" />
      <polyline points="14 2 14 8 20 8" strokeLinecap="round" />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" strokeLinecap="round" />
      <circle cx="12" cy="7" r="4" strokeLinecap="round" />
    </svg>
  );
}
