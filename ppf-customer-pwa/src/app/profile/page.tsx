"use client";

import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth-store";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { LogoMark } from "@/components/icons";

export default function ProfilePage() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  return (
    <AuthGuard>
      <AppShell>
        <main className="ppf-container max-w-lg py-5 lg:py-8">
          <h1 className="text-[22px] font-bold">Account</h1>

          <div className="ppf-card mt-5 overflow-hidden">
            <div className="bg-gradient-to-br from-ppf-primary to-[#c026d3] p-6 text-white">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
                <LogoMark size={36} />
              </div>
              <h2 className="mt-4 text-lg font-bold">{user?.companyName}</h2>
              <p className="text-sm text-white/80">{user?.email}</p>
            </div>
            <div className="divide-y divide-ppf-border">
              <div className="flex justify-between px-5 py-3.5 text-sm">
                <span className="text-ppf-muted">Role</span>
                <span className="font-semibold">{user?.role?.replace(/_/g, " ")}</span>
              </div>
              <div className="flex justify-between px-5 py-3.5 text-sm">
                <span className="text-ppf-muted">Account ID</span>
                <span className="font-mono text-xs">{user?.id.slice(0, 8)}…</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="mt-6 w-full rounded-2xl border border-ppf-border py-3.5 text-sm font-semibold text-ppf-muted hover:border-ppf-primary hover:text-ppf-primary"
            onClick={async () => { await logout(); router.push("/login"); }}
          >
            Sign out
          </button>
        </main>
      </AppShell>
    </AuthGuard>
  );
}
