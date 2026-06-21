"use client";

import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";

export function PromoCarousel() {
  return (
    <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-ppf-primary to-[#c026d3] p-5 text-white shadow-[0_8px_28px_rgba(147,51,234,0.3)] sm:p-6">
      <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
        Deal of the day
      </span>
      <h2 className="mt-2 text-xl font-bold leading-tight sm:text-2xl">Organic Red Tomatoes</h2>
      <p className="mt-1 text-sm text-white/85">Get 20% OFF on your first kg — wholesale B2B pricing</p>
      <Link
        href="/catalog"
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-ppf-primary-dark"
      >
        Shop Now <ArrowRightIcon />
      </Link>
    </div>
  );
}

export function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-[17px] font-bold">{title}</h2>
      {count !== undefined && <span className="text-sm text-ppf-muted">{count} items</span>}
    </div>
  );
}
