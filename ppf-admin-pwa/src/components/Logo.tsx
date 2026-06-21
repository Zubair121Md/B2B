export function AdminLogo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
      <rect width="40" height="40" rx="10" fill="#9333EA" />
      <path d="M20 8c-4 6-8 10-8 15a8 8 0 1 0 16 0c0-5-4-9-8-15z" fill="white" fillOpacity="0.95" />
    </svg>
  );
}
