export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !/^[1-9]\d{0,14}$/.test(id)) return new Response(null, { status: 400 });
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const response = await fetch(`https://api.deezer.com/track/${id}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return new Response(null, { status: 502, headers });
    const { preview } = await response.json();
    const url = typeof preview === 'string' && preview ? new URL(preview) : null;
    if (!url || url.protocol !== 'https:' || !url.hostname.endsWith('.dzcdn.net')) {
      return new Response(null, { status: 404, headers });
    }
    return new Response(null, {
      status: 307,
      headers: { ...headers, Location: url.href },
    });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
