"use client";

import { SearchIcon } from "@/components/icons";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

export function SearchBar({ value, onChange, placeholder = "Search fresh vegetables..." }: Props) {
  return (
    <div className="flex gap-3">
      <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-[52px] items-center justify-center text-ppf-muted">
          <SearchIcon />
        </span>
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="ppf-input ppf-input--with-icon h-[52px] w-full text-[15px]"
        />
      </div>
      <button
        type="button"
        className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-ppf-primary text-white shadow-[var(--ppf-shadow-sm)]"
        aria-label="Filter"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="4" y1="6" x2="20" y2="6" strokeLinecap="round" />
          <line x1="8" y1="12" x2="16" y2="12" strokeLinecap="round" />
          <line x1="10" y1="18" x2="14" y2="18" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
