"use client";
import { useEffect, useSyncExternalStore } from "react";

// Install support shared by the whole app: registers the service worker and
// keeps the browser's install prompt (Android/desktop Chrome, Edge, Samsung
// Internet) so the title screen can offer a "Pasang aplikasi" button.
let deferred = null;
let installed = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function platform() {
  if (typeof window === "undefined") return { standalone: false, ios: false, mobile: false };
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
  const mobile = ios || /Android|Mobi/i.test(ua);
  return { standalone, ios, mobile };
}

let snapshot = { canPrompt: false, installed: false, standalone: false, ios: false, mobile: false };
function refresh() {
  const p = platform();
  snapshot = { canPrompt: !!deferred, installed: installed || p.standalone, ...p };
  emit();
}
const serverSnapshot = snapshot;

export function useAppInstall() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  async function install() {
    if (!deferred) return "manual";
    const prompt = deferred;
    deferred = null;
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    refresh();
    return choice?.outcome === "accepted" ? "accepted" : "dismissed";
  }
  return { ...state, install };
}

export default function AppInstall() {
  useEffect(() => {
    const onPrompt = (event) => { event.preventDefault(); deferred = event; refresh(); };
    const onInstalled = () => { installed = true; deferred = null; refresh(); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    refresh();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
