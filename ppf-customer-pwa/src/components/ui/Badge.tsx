const tones: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CONFIRMED: "bg-blue-50 text-blue-800 border-blue-200",
  PACKED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DISPATCHED: "bg-violet-50 text-violet-800 border-violet-200",
  DELIVERED: "bg-green-50 text-green-800 border-green-200",
  FAILED: "bg-red-50 text-red-800 border-red-200",
  CANCELLED: "bg-zinc-100 text-zinc-600 border-zinc-200",
  INVOICED: "bg-orange-50 text-orange-800 border-orange-200",
};

export function Badge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tones[status] ?? "bg-zinc-100 text-zinc-700 border-zinc-200"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}
