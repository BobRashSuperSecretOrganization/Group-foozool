export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !/^[1-9]\d{0,14}$/.test(id)) return new Response(null, { status: 400 });

  try {
    const response = await fetch(`https://api.deezer.com/track/${id}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const { album } = await response.json();
    const url = typeof album?.cover_big === 'string' && album.cover_big ? new URL(album.cover_big) : null;
    if (!url || url.protocol !== 'https:' || !url.hostname.endsWith('.dzcdn.net')) {
      return new Response(null, { status: 404 });
    }
    return new Response(null, {
      status: 307,
      headers: { Location: url.href, 'Cache-Control': 'public, max-age=86400' },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
