"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { IconField } from "@/components/ui/IconField";
import { ArrowRightIcon, LockIcon, LogoMark, MailIcon, PhoneIcon, UserIcon } from "@/components/icons";

export default function RegisterPage() {
  const router = useRouter();
  const { register, user, hydrated } = useAuthStore();
  const [form, setForm] = useState({ email: "", password: "", companyName: "", phone: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (hydrated && user) router.replace("/catalog");
  }, [hydrated, user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        companyName: form.companyName,
        phone: form.phone || undefined,
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) return null;

  if (success) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-ppf-bg p-5">
        <div className="ppf-card w-full max-w-md p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ppf-primary-light">
            <LogoMark size={36} />
          </div>
          <h1 className="mt-4 text-xl font-bold">Registration submitted</h1>
          <p className="mt-2 text-sm leading-relaxed text-ppf-muted">
            Your account is pending admin approval. You&apos;ll be able to sign in once approved.
          </p>
          <Link href="/login" className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-ppf-primary py-3.5 font-bold text-white">
            Back to sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-ppf-bg p-5 sm:p-8">
      <form onSubmit={onSubmit} className="ppf-card relative w-full max-w-[440px] overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-ppf-primary-light opacity-60" />
        <div className="pointer-events-none absolute -bottom-8 -left-8 h-32 w-32 rounded-full bg-ppf-accent-soft opacity-80" />

        <div className="relative">
          <LogoMark size={44} />
          <h1 className="mt-4 text-2xl font-bold text-ppf-text">Start Fresh Today</h1>
          <p className="mt-1 text-sm text-ppf-muted">Create an account to order farm-fresh vegetables for your business.</p>
        </div>

        {error && <div className="relative mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="relative mt-5 space-y-4">
          {[
            { label: "Company name", key: "companyName" as const, icon: <UserIcon />, type: "text", placeholder: "Your Business Ltd" },
            { label: "Email address", key: "email" as const, icon: <MailIcon />, type: "email", placeholder: "you@company.com" },
            { label: "Phone number", key: "phone" as const, icon: <PhoneIcon />, type: "tel", placeholder: "+919876543210" },
            { label: "Password", key: "password" as const, icon: <LockIcon />, type: "password", placeholder: "Min. 8 characters" },
          ].map((f) => (
            <label key={f.key} className="block space-y-2">
              <span className="text-sm font-semibold text-ppf-text">{f.label}</span>
              <IconField
                icon={f.icon}
                type={f.type}
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                required={f.key !== "phone"}
                minLength={f.key === "password" ? 8 : undefined}
              />
            </label>
          ))}
        </div>

        <button type="submit" disabled={loading} className="relative mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-ppf-primary py-4 font-bold text-white shadow-[0_8px_24px_rgba(147,51,234,0.3)] disabled:opacity-60">
          {loading ? "Submitting..." : "Create Account"}
          {!loading && <ArrowRightIcon />}
        </button>

        <p className="relative mt-5 text-center text-sm text-ppf-muted">
          Already have an account? <Link href="/login" className="font-bold text-ppf-primary hover:underline">Log In</Link>
        </p>
      </form>
    </main>
  );
}
