"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";

type Driver = {
  id: string;
  licenseNumber: string | null;
  vehicleNumber: string | null;
  isAvailable: boolean;
  user: { companyName: string; email: string };
};

export default function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    void api<Driver[]>("/admin/drivers")
      .then(setDrivers)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  return (
    <div>
      <PageHeader title="Drivers" subtitle="Fleet and availability" />
      {error && <p className="mb-4 text-sm text-admin-danger">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {drivers.map((d) => (
          <div key={d.id} className="admin-card p-4">
            <p className="font-bold">{d.user.companyName}</p>
            <p className="text-xs text-admin-muted">{d.user.email}</p>
            <div className="mt-3 space-y-1 text-sm">
              <p><span className="text-admin-muted">Vehicle:</span> {d.vehicleNumber ?? "—"}</p>
              <p><span className="text-admin-muted">License:</span> {d.licenseNumber ?? "—"}</p>
              <p className={`font-semibold ${d.isAvailable ? "text-emerald-700" : "text-admin-muted"}`}>
                {d.isAvailable ? "Available" : "Unavailable"}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
