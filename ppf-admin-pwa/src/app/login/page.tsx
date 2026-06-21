"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { PageLoader } from "@/components/ui/PageLoader";
import { AdminLogo } from "@/components/Logo";

export default function AdminLoginPage() {
  const router = useRouter();
  const { login, user, hydrated } = useAuthStore();
  const [email, setEmail] = useState("admin@purplepatchfarms.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (hydrated && user) router.replace("/dashboard");
  }, [hydrated, user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) return <PageLoader />;

  return (
    <main className="flex min-h-dvh">
      <section className="hidden flex-1 flex-col justify-between bg-admin-sidebar p-10 text-white lg:flex">
        <div>
          <AdminLogo />
          <h1 className="mt-8 max-w-sm text-3xl font-bold leading-tight">Operations dashboard for Purple Patch Farms</h1>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/70">Manage orders, shipments, buyers, and reports in one place.</p>
        </div>
        <p className="text-xs text-white/50">Authorized personnel only</p>
      </section>

      <section className="flex flex-1 items-center justify-center bg-admin-bg p-5 sm:p-8">
        <form onSubmit={onSubmit} className="admin-card w-full max-w-[400px] space-y-4 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-bold">Admin sign in</h1>
            <p className="mt-1 text-sm text-admin-muted">Enter your credentials to continue</p>
          </div>
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <label className="block text-sm font-medium">
            Email
            <input className="admin-input mt-1.5" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input className="admin-input mt-1.5" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button type="submit" disabled={loading} className="w-full rounded-xl bg-admin-primary py-3 text-sm font-semibold text-white hover:bg-[#146c47] disabled:opacity-60">
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
