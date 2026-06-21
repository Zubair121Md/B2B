const tones: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  PAID: "bg-emerald-50 text-emerald-800",
  CONFIRMED: "bg-blue-50 text-blue-800",
  PACKED: "bg-indigo-50 text-indigo-800",
  DISPATCHED: "bg-violet-50 text-violet-800",
  DELIVERED: "bg-green-50 text-green-800",
  FAILED: "bg-red-50 text-red-800",
  CANCELLED: "bg-zinc-100 text-zinc-600",
  INVOICED: "bg-orange-50 text-orange-800",
  ASSIGNED: "bg-blue-50 text-blue-800",
  PICKED_UP: "bg-indigo-50 text-indigo-800",
  IN_TRANSIT: "bg-violet-50 text-violet-800",
  FAILED_DELIVERY: "bg-red-50 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[status] ?? "bg-zinc-100 text-zinc-700"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
