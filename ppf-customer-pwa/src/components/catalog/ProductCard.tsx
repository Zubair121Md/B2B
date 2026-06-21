"use client";

import { formatPaiseShort } from "@/lib/api";
import { ProductPlaceholder } from "@/components/icons";

type Product = {
  id: string;
  name: string;
  priceInPaise: number;
  unit: string;
  stock: number;
  seller: { businessName: string };
};

type Props = {
  product: Product;
  onAdd: (product: Product) => void;
};

export function ProductCard({ product, onAdd }: Props) {
  const outOfStock = product.stock < 1;

  return (
    <article className="ppf-card relative flex flex-col overflow-hidden p-3 transition-transform active:scale-[0.98]">
      <div className="relative h-[118px] sm:h-[128px]">
        <ProductPlaceholder name={product.name} />
        {outOfStock && (
          <span className="absolute inset-0 flex items-center justify-center rounded-[14px] bg-black/40 text-xs font-bold text-white">
            Sold out
          </span>
        )}
        {!outOfStock && (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="absolute -bottom-3 right-1 flex h-10 w-10 items-center justify-center rounded-xl bg-ppf-primary text-xl font-light text-white shadow-[0_4px_16px_rgba(147,51,234,0.45)]"
            aria-label={`Add ${product.name}`}
          >
            +
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col">
        <h3 className="line-clamp-2 text-[14px] font-bold leading-snug">{product.name}</h3>
        <p className="mt-0.5 text-[11px] text-ppf-muted">{product.unit} · {product.seller.businessName}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="text-[17px] font-extrabold text-ppf-primary">{formatPaiseShort(product.priceInPaise)}</span>
          <span className="text-[10px] font-medium text-ppf-muted">{product.stock} left</span>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="ppf-card p-3">
      <div className="ppf-skeleton h-[118px] rounded-[14px]" />
      <div className="mt-4 space-y-2">
        <div className="ppf-skeleton h-4 w-4/5" />
        <div className="ppf-skeleton h-3 w-1/2" />
        <div className="ppf-skeleton h-5 w-1/3" />
      </div>
    </div>
  );
}
