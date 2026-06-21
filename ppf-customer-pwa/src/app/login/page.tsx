"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { ArrowRightIcon, LockIcon, LogoMark, MailIcon } from "@/components/icons";
import { IconField } from "@/components/ui/IconField";

export default function LoginPage() {
  const router = useRouter();
  const { login, user, hydrated } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (hydrated && user) router.replace("/catalog");
  }, [hydrated, user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      router.push("/catalog");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ppf-bg">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-ppf-primary-light border-t-ppf-primary" />
      </div>
    );
  }

  return (
    <main className="min-h-dvh bg-ppf-bg lg:flex">
      <section className="auth-hero relative flex min-h-[38vh] flex-col items-center justify-end pb-12 lg:min-h-dvh lg:w-[46%] lg:items-start lg:justify-between lg:p-12">
        <div className="absolute left-1/2 top-[max(1.5rem,env(safe-area-inset-top))] -translate-x-1/2 rounded-full bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur lg:left-12 lg:translate-x-0">
          <div className="flex items-center gap-2.5">
            <LogoMark size={28} />
            <span className="text-sm font-bold text-ppf-text">Purple Patch Farms</span>
          </div>
        </div>
        <p className="hidden max-w-sm text-sm leading-relaxed text-white/85 lg:block">
          B2B wholesale · Farm-fresh produce delivered to your market
        </p>
      </section>

      <section className="relative -mt-6 flex flex-1 flex-col rounded-t-[32px] bg-ppf-surface px-6 pb-10 pt-9 shadow-[0_-12px_48px_rgba(126,34,206,0.1)] lg:mt-0 lg:justify-center lg:rounded-none lg:shadow-none lg:px-14">
        <div className="mx-auto w-full max-w-[400px]">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ppf-text">Welcome Back!</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ppf-muted">
            Freshness awaits. Sign in to continue shopping.
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          <form onSubmit={onSubmit} className="mt-7 space-y-5">
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-ppf-text">Email</span>
              <IconField
                icon={<MailIcon />}
                type="email"
                autoComplete="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-semibold text-ppf-text">Password</span>
              <IconField
                icon={<LockIcon />}
                type={showPw ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                trailing={
                  <button type="button" className="text-xs font-bold text-ppf-primary" onClick={() => setShowPw(!showPw)}>
                    {showPw ? "Hide" : "Show"}
                  </button>
                }
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-3 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ppf-primary py-[17px] text-base font-bold text-white shadow-[0_10px_28px_rgba(147,51,234,0.38)] transition hover:bg-ppf-primary-dark active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Login"}
              {!loading && <ArrowRightIcon />}
            </button>
          </form>

          <p className="mt-8 text-center text-sm leading-relaxed text-ppf-muted">
            New to Purple Patch Farms?{" "}
            <Link href="/register" className="font-bold text-ppf-primary hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
