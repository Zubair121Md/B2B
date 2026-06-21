"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";

type Market = { id: string; name: string; city: string };
type RouteMarket = { id: string; sequence: number; market: Market };
type Route = {
  id: string;
  name: string;
  isActive: boolean;
  routeMarkets: RouteMarket[];
};

export default function RoutesPage() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [routeName, setRouteName] = useState("");
  const [addForm, setAddForm] = useState({ routeId: "", marketId: "", sequence: "1" });
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [routeData, marketData] = await Promise.all([
      api<Route[]>("/admin/routes"),
      api<Market[]>("/admin/markets"),
    ]);
    setRoutes(routeData);
    setMarkets(marketData);
  }, []);

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, [load]);

  async function createRoute(e: React.FormEvent) {
    e.preventDefault();
    await api("/admin/routes", { method: "POST", body: JSON.stringify({ name: routeName }) });
    setRouteName("");
    await load();
  }

  async function addMarketToRoute(e: React.FormEvent) {
    e.preventDefault();
    await api(`/admin/routes/${addForm.routeId}/markets`, {
      method: "POST",
      body: JSON.stringify({
        marketId: addForm.marketId,
        sequence: Number(addForm.sequence),
      }),
    });
    await load();
  }

  async function removeMarket(routeId: string, marketId: string) {
    await api(`/admin/routes/${routeId}/markets/${marketId}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Routes" subtitle="Delivery routes and market sequence" />

      <form onSubmit={createRoute} className="admin-card flex flex-wrap gap-3 p-4">
        <input className="admin-input max-w-xs flex-1" placeholder="Route name" value={routeName} onChange={(e) => setRouteName(e.target.value)} required />
        <button type="submit" className="rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-semibold text-white">Create route</button>
      </form>

      <form onSubmit={addMarketToRoute} className="admin-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <select className="admin-input" value={addForm.routeId} onChange={(e) => setAddForm({ ...addForm, routeId: e.target.value })} required>
          <option value="">Select route</option>
          {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select className="admin-input" value={addForm.marketId} onChange={(e) => setAddForm({ ...addForm, marketId: e.target.value })} required>
          <option value="">Select market</option>
          {markets.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.city}</option>)}
        </select>
        <input className="admin-input" type="number" min={1} placeholder="Sequence" value={addForm.sequence} onChange={(e) => setAddForm({ ...addForm, sequence: e.target.value })} required />
        <button type="submit" className="rounded-xl bg-admin-primary px-4 py-2.5 text-sm font-semibold text-white">Add to route</button>
      </form>

      {error && <p className="text-sm text-admin-danger">{error}</p>}

      <div className="space-y-4">
        {routes.map((route) => (
          <div key={route.id} className="admin-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{route.name}</h3>
              <span className="text-xs text-admin-muted">{route.isActive ? "Active" : "Inactive"}</span>
            </div>
            {route.routeMarkets.length === 0 ? (
              <p className="mt-2 text-sm text-admin-muted">No markets on this route yet.</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {route.routeMarkets.map((rm) => (
                  <li key={rm.id} className="flex items-center justify-between rounded-lg bg-admin-bg px-3 py-2 text-sm">
                    <span>
                      <span className="mr-2 font-bold text-admin-primary">#{rm.sequence}</span>
                      {rm.market.name} — {rm.market.city}
                    </span>
                    <button type="button" className="text-xs text-admin-danger" onClick={() => void removeMarket(route.id, rm.market.id)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
