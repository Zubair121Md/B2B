import { type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-ppf-primary text-white hover:bg-ppf-primary-dark shadow-sm",
  secondary: "bg-ppf-primary-light text-ppf-primary-dark hover:bg-[#d4eddf]",
  ghost: "bg-transparent text-ppf-muted hover:bg-ppf-primary-light hover:text-ppf-text",
  danger: "bg-red-50 text-ppf-danger hover:bg-red-100",
  outline: "border border-ppf-border bg-ppf-surface text-ppf-text hover:border-ppf-primary hover:text-ppf-primary",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm rounded-lg",
  md: "h-11 px-4 text-[15px] rounded-xl",
  lg: "h-12 px-6 text-base rounded-xl",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  className = "",
  disabled,
  type = "button",
  children,
  ...props
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        fullWidth ? "w-full" : "",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
