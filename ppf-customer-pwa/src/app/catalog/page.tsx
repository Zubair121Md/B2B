"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CATEGORIES } from "@/lib/product-visuals";
import { useCartStore } from "@/stores/cart-store";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { HomeHeader } from "@/components/layout/HomeHeader";
import { CategoryChips } from "@/components/catalog/CategoryChips";
import { PromoCarousel, SectionHeader } from "@/components/catalog/PromoCarousel";
import { ProductCard, ProductCardSkeleton } from "@/components/catalog/ProductCard";
import { SearchBar } from "@/components/catalog/SearchBar";

type Product = {
  id: string;
  name: string;
  priceInPaise: number;
  unit: string;
  stock: number;
  seller: { businessName: string };
};

export default function CatalogPage() {
  const addItem = useCartStore((s) => s.addItem);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (search) params.set("search", search);
      if (category === "kg") params.set("unit", "kg");
      const data = await api<{ products: Product[] }>(`/products?${params}`);
      let list = data.products;
      if (category === "vegetables") {
        list = list.filter((p) => !p.name.toLowerCase().includes("seed"));
      }
      setProducts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load catalog");
    } finally {
      setLoading(false);
    }
  }, [search, category]);

  useEffect(() => {
    const timer = setTimeout(() => void loadProducts(), search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadProducts, search]);

  const handleAdd = useCallback(
    (product: Product) => {
      addItem({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        priceInPaise: product.priceInPaise,
      });
    },
    [addItem],
  );

  return (
    <AuthGuard>
      <AppShell variant="home">
        <main className="ppf-container space-y-5 py-5 lg:space-y-7 lg:py-8">
          <HomeHeader />
          <SearchBar value={search} onChange={setSearch} />
          <CategoryChips categories={CATEGORIES} active={category} onChange={setCategory} />
          <PromoCarousel />

          <div className="rounded-[18px] bg-gradient-to-r from-[#581c87] to-ppf-primary p-4 text-white flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">Free delivery</p>
              <p className="text-sm font-bold">Orders over ₹2,500 ship free</p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="3" width="15" height="13" rx="1" /><path d="M16 8h4l3 5v4h-3M16 16H7" strokeLinecap="round" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>
            </div>
          </div>

          <section className="space-y-4">
            <SectionHeader title="Fresh Vegetables" count={loading ? undefined : products.length} />

            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
            )}

            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="ppf-card flex flex-col items-center px-6 py-14 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ppf-primary-light">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#9333ea" strokeWidth="1.8"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                </div>
                <p className="mt-4 text-base font-bold">No vegetables found</p>
                <p className="mt-1 text-sm text-ppf-muted">Try another search or category</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} onAdd={handleAdd} />
                ))}
              </div>
            )}
          </section>
        </main>
      </AppShell>
    </AuthGuard>
  );
}
