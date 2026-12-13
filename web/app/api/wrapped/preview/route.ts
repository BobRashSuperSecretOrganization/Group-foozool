export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  if (!id || !/^[1-9]\d{0,14}$/.test(id)) return new Response(null, { status: 400 });
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10000)]);
    const response = await fetch(`https://api.deezer.com/track/${id}`, {
      ...(params.has('retry') ? { cache: 'no-store' as const } : { next: { revalidate: 60 } }),
      signal,
    });
    if (!response.ok) return new Response(null, { status: 502, headers });
    const { preview } = await response.json();
    const url = typeof preview === 'string' && preview ? new URL(preview) : null;
    if (!url || url.protocol !== 'https:' || !url.hostname.endsWith('.dzcdn.net')) {
      return new Response(null, { status: 404, headers });
    }
    // Keep playback on the same origin. A browser stall on the CDN redirect
    // otherwise leaves play() waiting even after the preview URL was resolved.
    const range = request.headers.get('range');
    const audio = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: range ? { Range: range } : undefined,
      signal,
    });
    const mediaHeaders = new Headers(headers);
    if (audio.status === 416) {
      const contentRange = audio.headers.get('content-range');
      if (contentRange) mediaHeaders.set('content-range', contentRange);
      return new Response(null, { status: 416, headers: mediaHeaders });
    }
    if (!audio.ok || !audio.body) return new Response(null, { status: 502, headers });

    mediaHeaders.set('content-type', 'audio/mpeg');
    for (const name of ['accept-ranges', 'content-range', 'content-length']) {
      const value = audio.headers.get(name);
      if (value) mediaHeaders.set(name, value);
    }
    return new Response(audio.body, { status: audio.status, headers: mediaHeaders });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
