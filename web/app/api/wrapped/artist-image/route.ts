const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get('name')?.trim();
  if (!name || name.length > 160) return new Response(null, { status: 400 });

  try {
    const query = new URLSearchParams({ q: name, limit: '12' });
    const response = await fetch(`https://api.deezer.com/search/artist?${query}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const { data } = await response.json();
    const matches = Array.isArray(data) ? data.filter(artist =>
      typeof artist?.name === 'string' && normalize(artist.name) === normalize(name)) : [];
    const picture = matches.length === 1 ? matches[0].picture_big : null;
    const url = typeof picture === 'string' && picture ? new URL(picture) : null;
    if (!url || url.protocol !== 'https:' || !url.hostname.endsWith('.dzcdn.net')
      || !/^\/images\/artist\/[\da-f]{32}\//i.test(url.pathname)) {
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
