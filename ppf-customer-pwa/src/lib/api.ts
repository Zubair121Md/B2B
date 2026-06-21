const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type ApiOptions = RequestInit & { skipAuth?: boolean };

let getAccessToken: () => string | null = () => null;
let setAccessToken: (token: string | null) => void = () => {};
let setUser: (user: unknown) => void = () => {};
let onUnauthorized: () => void = () => {};

let refreshPromise: Promise<string | null> | null = null;
let refreshFailed = false;

export function bindAuth(
  getToken: () => string | null,
  setToken: (token: string | null) => void,
  setUserFn: (user: unknown) => void,
  onLogout: () => void,
) {
  getAccessToken = getToken;
  setAccessToken = setToken;
  setUser = setUserFn;
  onUnauthorized = onLogout;
}

export function resetRefreshState() {
  refreshFailed = false;
  refreshPromise = null;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshFailed) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) refreshFailed = true;
      return null;
    }
    const data = (await res.json()) as { accessToken: string; user: unknown };
    setAccessToken(data.accessToken);
    setUser(data.user);
    refreshFailed = false;
    return data.accessToken;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { skipAuth, ...init } = options;
  const headers = new Headers(init.headers);

  if (!skipAuth) {
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !skipAuth && !path.startsWith("/auth/")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.set("Authorization", `Bearer ${newToken}`);
      res = await fetch(`${API_URL}${path}`, {
        ...init,
        headers,
        credentials: "include",
      });
    } else {
      onUnauthorized();
      throw new Error("Session expired. Please sign in again.");
    }
  }

  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: res.statusText }))) as { error?: string };
    throw new Error(err.error ?? "Request failed");
  }

  return res.json() as Promise<T>;
}

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function formatPaiseShort(paise: number): string {
  const rupees = paise / 100;
  return rupees % 1 === 0 ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}
