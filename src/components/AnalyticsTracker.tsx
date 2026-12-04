"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function AnalyticsTracker() {
  const path = usePathname();
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    if (!path || lastPath.current === path) return;
    lastPath.current = path;
    try {
      let session = sessionStorage.getItem("portfolio-visit-id");
      if (!session) {
        session = crypto.randomUUID();
        sessionStorage.setItem("portfolio-visit-id", session);
      }
      let source = "direct";
      if (document.referrer) {
        const host = new URL(document.referrer).hostname;
        if (host && host !== location.hostname) source = host;
      }
      void fetch("/api/analytics/track", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, path, source }), keepalive: true,
      }).catch(() => {});
    } catch { /* The portfolio works without analytics or browser storage. */ }
  }, [path]);
  return null;
}
