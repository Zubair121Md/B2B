"use client";

import { create } from "zustand";
import { api, bindAuth, resetRefreshState } from "@/lib/api";

export type User = {
  id: string;
  email: string;
  role: string;
  companyName: string;
};

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);
let hydratePromise: Promise<void> | null = null;

type AuthState = {
  accessToken: string | null;
  user: User | null;
  hydrated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set, get) => {
  bindAuth(
    () => get().accessToken,
    (token) => set({ accessToken: token }),
    (user) => set({ user: user as User | null }),
    () => set({ accessToken: null, user: null }),
  );

  return {
    accessToken: null,
    user: null,
    hydrated: false,

    async login(email, password) {
      resetRefreshState();
      const data = await api<{ accessToken: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipAuth: true,
      });
      if (!ADMIN_ROLES.has(data.user.role)) {
        throw new Error("Admin access only");
      }
      set({ accessToken: data.accessToken, user: data.user, hydrated: true });
    },

    async logout() {
      try {
        await api("/auth/logout", { method: "POST" });
      } finally {
        resetRefreshState();
        set({ accessToken: null, user: null });
      }
    },

    async hydrate() {
      if (get().hydrated) return;
      if (hydratePromise) return hydratePromise;

      hydratePromise = (async () => {
        try {
          resetRefreshState();
          const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/auth/refresh`, {
            method: "POST",
            credentials: "include",
          });
          if (res.ok) {
            const data = (await res.json()) as { accessToken: string; user: User };
            if (!ADMIN_ROLES.has(data.user.role)) {
              set({ accessToken: null, user: null, hydrated: true });
              return;
            }
            set({ accessToken: data.accessToken, user: data.user, hydrated: true });
          } else {
            set({ accessToken: null, user: null, hydrated: true });
          }
        } catch {
          set({ accessToken: null, user: null, hydrated: true });
        } finally {
          hydratePromise = null;
        }
      })();

      return hydratePromise;
    },
  };
});
