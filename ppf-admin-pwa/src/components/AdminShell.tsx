"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { AdminLogo } from "@/components/Logo";

const links = [
  { href: "/dashboard", label: "Orders" },
  { href: "/dashboard/shipments", label: "Shipments" },
  { href: "/dashboard/pending-customers", label: "Buyers" },
  { href: "/dashboard/products", label: "Products" },
  { href: "/dashboard/sellers", label: "Sellers" },
  { href: "/dashboard/markets", label: "Markets" },
  { href: "/dashboard/routes", label: "Routes" },
  { href: "/dashboard/drivers", label: "Drivers" },
  { href: "/dashboard/reports", label: "Reports" },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-1">
      {links.map((l) => {
        const active = pathname === l.href || (l.href !== "/dashboard" && pathname.startsWith(l.href));
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={onNavigate}
            className={`block rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active ? "bg-admin-sidebar-hover text-white" : "text-white/70 hover:bg-admin-sidebar-hover hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-dvh">
      {mobileOpen && (
        <button type="button" className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu" />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-admin-sidebar text-white transition-transform lg:static lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="border-b border-white/10 p-5">
          <div className="flex items-center gap-2.5">
            <AdminLogo />
            <div>
              <p className="font-bold leading-tight">PPF Admin</p>
              <p className="text-xs text-white/60">Operations</p>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <NavLinks onNavigate={() => setMobileOpen(false)} />
        </div>
        <div className="border-t border-white/10 p-4 text-xs text-white/60">
          <p className="truncate font-medium text-white/90">{user?.email}</p>
          <button type="button" className="mt-2 text-sm text-white/80 underline hover:text-white" onClick={async () => { await logout(); router.push("/login"); }}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-admin-border bg-admin-surface/95 px-4 backdrop-blur-md lg:hidden">
          <button type="button" className="rounded-lg p-2 hover:bg-admin-primary-light" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
          </button>
          <p className="font-bold">PPF Admin</p>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
