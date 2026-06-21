"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    void (async () => {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.unregister();
      }
      await caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
      await navigator.serviceWorker.register("/sw.js");
    })().catch(() => {
      // Non-fatal in dev
    });
  }, []);

  return null;
}
