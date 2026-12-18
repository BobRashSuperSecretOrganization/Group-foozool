import type { WrappedResponse } from "../../../lib/wrapped";

// A tab can outlive a deployment. Only refresh for a retired script, never
// for a graphics error or when the network is down.
const key = "compusic:resume-box";

export async function recoverMissingStage(error: unknown, id: string, signal: AbortSignal) {
  if (!(error instanceof Error) || error.name !== "ChunkLoadError"
    || !("request" in error) || typeof error.request !== "string") return;
  const url = new URL(error.request, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/_next/static/")) return;
  const response = await fetch(url, {
    method: "HEAD", cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
  });
  if (response.status !== 404 || signal.aborted) return;
  sessionStorage.setItem(key, JSON.stringify({ id, time: Date.now() }));
  location.reload();
  return true;
}

export async function resumeBox(signal: AbortSignal) {
  const marker = sessionStorage.getItem(key);
  if (!marker) return;
  sessionStorage.removeItem(key);
  const { id, time } = JSON.parse(marker);
  if (typeof id !== "string" || !Number.isFinite(time) || Date.now() - time > 60000) return;
  const response = await fetch(`/api/wrapped?id=${encodeURIComponent(id)}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  if (!response.ok) return;
  const result: WrappedResponse = await response.json();
  if (result.status === "ok" && result.wrapped.figure && result.wrapped.person.id === id) return result.wrapped;
}
