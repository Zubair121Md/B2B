export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold text-admin-text sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-admin-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
