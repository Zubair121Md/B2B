"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth-store";
import { AdminShell } from "@/components/AdminShell";
import { PageLoader } from "@/components/ui/PageLoader";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, hydrated } = useAuthStore();

  useEffect(() => {
    if (hydrated && !user) router.replace("/login");
  }, [hydrated, user, router]);

  if (!hydrated) return <PageLoader />;
  if (!user) return null;

  return <AdminShell>{children}</AdminShell>;
}
