export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="admin-card p-4 sm:p-5">
      <p className="text-sm font-medium text-admin-muted">{label}</p>
      <p className="mt-2 text-2xl font-bold text-admin-text">{value}</p>
    </div>
  );
}
