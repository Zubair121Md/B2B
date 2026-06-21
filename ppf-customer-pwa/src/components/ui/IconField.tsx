"use client";

import { type InputHTMLAttributes, type ReactNode } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  icon: ReactNode;
  trailing?: ReactNode;
};

/** Input with left icon — padding is handled in CSS so icons never overlap text. */
export function IconField({ icon, trailing, className = "", ...props }: Props) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-[52px] items-center justify-center text-ppf-muted">
        {icon}
      </span>
      <input
        className={`ppf-input ppf-input--with-icon ${trailing ? "ppf-input--with-trailing" : ""} ${className}`}
        {...props}
      />
      {trailing && (
        <span className="absolute inset-y-0 right-0 flex items-center pr-4">{trailing}</span>
      )}
    </div>
  );
}
