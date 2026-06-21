"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth-store";

const PUBLIC_PATHS = new Set(["/login", "/register"]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (PUBLIC_PATHS.has(pathname)) {
      useAuthStore.setState({ hydrated: true });
      return;
    }
    void hydrate();
  }, [hydrate, pathname]);

  return <>{children}</>;
}
