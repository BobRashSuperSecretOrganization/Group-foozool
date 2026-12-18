import { useCallback, useEffect, useRef, useState } from "react";
import type { WrappedData } from "../../lib/wrapped";

type View = [number, string, number, number, number]; // index, screen, visible ms, opens, saves
const optOut = "cw-no-stats";
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
const device = () => matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop";

type Delivery = "ok" | "privacy" | "unavailable";
async function send(body: object): Promise<Delivery> {
  const data = JSON.stringify(body);
  if (document.hidden && navigator.sendBeacon?.("/api/measure", new Blob([data], {type:"application/json"}))) return "ok";
  try {
    const response = await fetch("/api/measure", { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" }, body: data });
    if (response.headers.get("X-Measurement") === "privacy") return "privacy";
    return response.status === 204 ? "ok" : "unavailable";
  } catch { return "unavailable"; }
}

function visit() {
  const now = Date.now();
  let id = newId();
  try {
    const prev = sessionStorage.getItem("cw-visit")?.split(":");
    if (prev && now - Number(prev[1]) < 1800000) id = prev[0];
    sessionStorage.setItem("cw-visit", id + ":" + now);
  } catch { /* Private browsing may disable storage. */ }
  return send({ kind: "visit", id, device: device() });
}

function begin(data: WrappedData, deck: string[], report: (result: Delivery) => void) {
  // A play has its own random key, deliberately independent of the browser visit.
  const meta = { kind: "play", id: newId(), device: device(), deck,
    edition: data.cutoff, subject: data.scope === "group" ? "group" : data.person.id };
  const views: View[] = [];
  let last = performance.now(), until = last + 60000, running = false, index = 0;
  let screen = "", blocked = false, sheet = false, dirty = false;

  function accrue() {
    const now = performance.now(), row = views.at(-1);
    if (running && row) {
      const delta = Math.max(0, Math.round(Math.min(now, until) - last));
      row[2] = Math.min(3600000, row[2] + delta);
      if (delta) dirty = true;
    }
    last = now;
  }
  function flush() {
    accrue();
    if (dirty) void send({ ...meta, views }).then(report);
    dirty = false;
    // Replay recent cumulative values so later checkpoints repair lost requests.
    if (views.length > 12) views.splice(0, views.length - 12);
  }
  function resume() {
    accrue();
    running = !blocked && !document.hidden && !!screen;
    if (running && views.at(-1)?.[1] !== screen) {
      views.push([index++, screen, 0, 0, 0]);
      until = last + 60000;
      dirty = true;
      if (index === 1 || screen === "recap" || views.length >= 16) flush();
    }
  }
  function pause() { flush(); running = false; }
  function visibility() { if (document.hidden) pause(); else { activity(); resume(); } }
  function activity() { accrue(); until = last + 60000; }
  function save() {
    const row = views.at(-1);
    if (row && sheet) { row[4] = Math.min(99, row[4]+1); dirty = true; flush(); }
  }
  const timer = setInterval(flush, 12000);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  document.addEventListener("visibilitychange", visibility, options);
  window.addEventListener("pagehide", pause, options);
  window.addEventListener("pageshow", visibility, options);
  window.addEventListener("cw-saved", save, options);
  for (const name of ["keydown", "pointerdown", "wheel"]) window.addEventListener(name, activity, options);
  return {
    update(next: string, waiting: boolean, open: boolean) {
      accrue();
      const row = views.at(-1);
      if (open && !sheet && row) { row[3] = Math.min(99, row[3]+1); dirty = true; flush(); }
      sheet = open;
      blocked = waiting || open;
      screen = next;
      resume();
    },
    close() { pause(); clearInterval(timer); listeners.abort(); },
  };
}

export function useMeasurement(data: WrappedData | null, stories: {id: string}[], screen: string,
                               waiting: boolean, sheet: boolean, preview: boolean) {
  const [delivery, setDelivery] = useState<Delivery>("ok");
  const [enabled, enable] = useState<boolean | null>(null);
  const [countOnly, setCountOnly] = useState(false);
  const counted = useRef<WrappedData | null>(null);
  const play = useRef<ReturnType<typeof begin> | null>(null);
  const report = useCallback((result: Delivery) => {
    if (result === "privacy") setCountOnly(true);
    setDelivery(result);
  }, []);
  useEffect(() => {
    if (preview || navigator.webdriver) return;
    setCountOnly(navigator.doNotTrack === "1" ||
      Boolean((navigator as Navigator & {globalPrivacyControl?: boolean}).globalPrivacyControl));
    try { enable(localStorage.getItem(optOut) !== "1"); } catch { enable(false); }
  }, [preview]);
  useEffect(() => {
    if (!enabled || countOnly) return;
    const check = () => void visit().then(report);
    if (!document.hidden) { check(); return; }
    document.addEventListener("visibilitychange", check, { once: true });
    return () => document.removeEventListener("visibilitychange", check);
  }, [enabled, countOnly, report]);
  useEffect(() => {
    // One increment on the first visible slide, even across tab switches and replays
    // of individual slides. Closing the recap resets this in-memory guard.
    if (!data) counted.current = null;
    if (!enabled || !countOnly || !data?.cutoff || !screen || waiting || sheet) return;
    const count = () => {
      if (document.hidden || counted.current === data) return;
      counted.current = data;
      void send({ kind: "count", edition: data.cutoff,
        subject: data.scope === "group" ? "group" : data.person.id }).then(report);
    };
    count();
    document.addEventListener("visibilitychange", count);
    return () => document.removeEventListener("visibilitychange", count);
  }, [enabled, countOnly, data, screen, waiting, sheet, report]);
  useEffect(() => {
    if (!enabled || countOnly || !data?.cutoff) return;
    play.current = begin(data, stories.map(s => s.id), report);
    return () => { play.current?.close(); play.current = null; };
  }, [enabled, countOnly, data, stories, report]);
  useEffect(() => {
    play.current?.update(screen, waiting, sheet);
  }, [enabled, countOnly, data, stories, screen, waiting, sheet]);
  return { enabled, delivery, countOnly, toggle() {
    try { localStorage.setItem(optOut, enabled ? "1" : "0"); } catch { /* session only */ }
    enable(!enabled);
  } };
}
