"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";

type PendingUser = {
  id: string;
  email: string;
  companyName: string;
  phone: string | null;
  createdAt: string;
};

export default function PendingCustomersPage() {
  const [users, setUsers] = useState<PendingUser[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const data = await api<PendingUser[]>("/admin/pending-customers");
    setUsers(data);
  }

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  async function approve(id: string) {
    await api(`/admin/pending-customers/${id}/approve`, { method: "PATCH" });
    await load();
  }

  async function reject(id: string) {
    await api(`/admin/pending-customers/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ reason: "Rejected by admin" }),
    });
    await load();
  }

  return (
    <div>
      <PageHeader title="Pending Buyers" subtitle={`${users.length} awaiting approval`} />
      {error && <p className="mb-4 text-sm text-admin-danger">{error}</p>}
      {users.length === 0 ? (
        <div className="admin-card p-8 text-center text-admin-muted">No pending registrations</div>
      ) : (
        <ul className="space-y-3">
          {users.map((u) => (
            <li key={u.id} className="admin-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold">{u.companyName}</p>
                <p className="text-sm text-admin-muted">{u.email}</p>
                {u.phone && <p className="text-xs text-admin-muted">{u.phone}</p>}
              </div>
              <div className="flex gap-2">
                <button type="button" className="rounded-lg bg-admin-primary px-4 py-2 text-sm font-semibold text-white" onClick={() => void approve(u.id)}>
                  Approve
                </button>
                <button type="button" className="rounded-lg border border-admin-border px-4 py-2 text-sm font-semibold" onClick={() => void reject(u.id)}>
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
