"use client";

import { useEffect } from "react";
import { offlineQueue } from "./device";

/**
 * Keeps the menu working through power cuts and weak signal: a service worker caches the menu pages
 * and data, and orders placed with no connection are sent as soon as it comes back.
 */
export function OfflineSupport() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    let flushing = false;
    const flush = async () => {
      if (flushing || !navigator.onLine) {
        return;
      }
      flushing = true;
      try {
        const waiting = offlineQueue.get();
        const left = [];
        for (const order of waiting) {
          try {
            const response = await fetch(order.url, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(order.body),
            });
            // A refusal from the server (e.g. a dish sold out meanwhile) will not succeed later either.
            if (response.status >= 500) {
              left.push(order);
            }
          } catch {
            left.push(order);
          }
        }
        offlineQueue.set(left);
      } finally {
        flushing = false;
      }
    };

    void flush();
    window.addEventListener("online", flush);
    const interval = window.setInterval(flush, 30000);
    return () => {
      window.removeEventListener("online", flush);
      window.clearInterval(interval);
    };
  }, []);
  return null;
}
