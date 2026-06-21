import { type InputHTMLAttributes } from "react";
import { IconField } from "./IconField";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
};

export function Input({ label, error, icon, className = "", id, ...props }: Props) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");
  return (
    <label className="block w-full space-y-2" htmlFor={inputId}>
      {label && <span className="text-sm font-semibold text-ppf-text">{label}</span>}
      {icon ? (
        <IconField icon={icon} id={inputId} className={className} {...props} />
      ) : (
        <input id={inputId} className={`ppf-input ${className}`} {...props} />
      )}
      {error && <span className="block text-sm text-ppf-danger">{error}</span>}
    </label>
  );
}
