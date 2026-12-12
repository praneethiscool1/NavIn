"use client";
import { useEffect } from "react";

// Registers the offline service worker on the deployed (HTTPS) site only, so local dev never serves stale files.
export default function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
