"use client";

type Category = { id: string; label: string };

const ICONS: Record<string, string> = {
  all: "ALL",
  vegetables: "VEG",
  kg: "KG",
};

export function CategoryChips({ categories, active, onChange }: {
  categories: readonly Category[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-bold">Categories</h2>
        <button type="button" className="text-sm font-semibold text-ppf-primary">See All</button>
      </div>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 scrollbar-none">
        {categories.map((cat) => {
          const isActive = active === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onChange(cat.id)}
              className="flex shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className={`flex h-14 w-14 items-center justify-center rounded-full text-[11px] font-bold transition-all ${
                  isActive
                    ? "bg-ppf-primary text-white ring-4 ring-ppf-primary-light"
                    : "bg-ppf-surface text-ppf-muted shadow-sm ring-1 ring-ppf-border"
                }`}
              >
                {ICONS[cat.id] ?? cat.label.slice(0, 3).toUpperCase()}
              </span>
              <span className={`text-[11px] font-semibold ${isActive ? "text-ppf-primary" : "text-ppf-muted"}`}>
                {cat.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
