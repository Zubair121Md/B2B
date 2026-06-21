"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { LogoMark } from "@/components/icons";
import { BottomNav } from "./BottomNav";

const desktopLinks = [
  { href: "/catalog", label: "Shop" },
  { href: "/cart", label: "Cart" },
  { href: "/orders", label: "Orders" },
  { href: "/profile", label: "Profile" },
];

export function AppShell({
  children,
  hideNav = false,
  variant = "default",
}: {
  children: React.ReactNode;
  hideNav?: boolean;
  variant?: "default" | "home";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const cartCount = useCartStore((s) => s.totalItems());
  const isHome = variant === "home";

  return (
    <div className="min-h-dvh bg-ppf-bg">
      <header className={`sticky top-0 z-40 border-b border-ppf-border bg-ppf-surface/95 backdrop-blur-md ${isHome ? "hidden lg:block" : ""}`}>
        <div className="ppf-container flex h-16 items-center justify-between gap-4">
          <Link href="/catalog" className="flex items-center gap-2.5">
            <LogoMark size={40} />
            <div>
              <p className="text-[15px] font-bold leading-tight">Purple Patch Farms</p>
              <p className="text-xs text-ppf-muted">Fresh B2B produce</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {desktopLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                  pathname.startsWith(link.href)
                    ? "bg-ppf-primary text-white"
                    : "text-ppf-muted hover:bg-ppf-primary-light hover:text-ppf-primary-dark"
                }`}
              >
                {link.label}
                {link.href === "/cart" && cartCount > 0 && (
                  <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ppf-accent px-1 text-[10px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <span className="text-sm font-medium text-ppf-muted">{user?.companyName}</span>
            <button
              type="button"
              onClick={async () => { await logout(); router.push("/login"); }}
              className="rounded-full border border-ppf-border px-4 py-2 text-sm font-semibold text-ppf-muted hover:border-ppf-primary hover:text-ppf-primary"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className={hideNav ? "" : "ppf-page"} style={{ paddingTop: isHome ? "var(--ppf-safe-top)" : undefined }}>
        {children}
      </div>
      {!hideNav && <BottomNav />}
    </div>
  );
}
