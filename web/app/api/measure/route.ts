// Only forward the measurement schema. Never forward request headers or visitor addresses.
export async function POST(request: Request) {
  const url = process.env.COMPUSIC_COLLECT_URL;
  const token = process.env.COMPUSIC_WRITE_TOKEN;
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  if (!url || !token) return new Response(null, { status: 503 });
  const size = Number(request.headers.get("content-length"));
  if (size < 1 || size > 8192 || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 400 });
  }
  try {
    const { kind, id, device, edition, subject, deck, views } = await request.json();
    const countOnly = request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1";
    if (countOnly && kind !== "count") {
      return new Response(null, { status: 204, headers: { "X-Measurement": "privacy" } });
    }
    if (kind !== "visit" && (!/^(group|listener-\d{1,9})$/.test(subject) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(edition))) throw Error();

    let body: string;
    if (kind === "count") {
      // Aggregate only. Never relay a visitor, device, slide list or timing.
      body = JSON.stringify({ kind, edition, subject });
    } else {
      if (!/^[a-f0-9]{32}$/.test(id) || !["mobile", "desktop"].includes(device)) throw Error();
      const visit = { kind, id, device };
      if (kind !== "visit" && (kind !== "play" || !Array.isArray(deck) || !Array.isArray(views))) throw Error();
      const release = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 10);
      body = JSON.stringify(kind === "visit" ? visit : { ...visit, subject, edition, deck, views, release });
    }
    const result = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body });
    return new Response(null, { status: result.ok ? 204 : result.status === 400 ? 400 : 503 });
  } catch (error) {
    return new Response(null, { status: error instanceof TypeError || error instanceof DOMException ? 503 : 400 });
  }
}
