import { findWrapped, findGroupWrapped } from "../../../lib/wrapped";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    if (url.searchParams.get('group') === '1') return Response.json(await findGroupWrapped());
    return Response.json(await findWrapped(url.searchParams.get("q") ?? "", url.searchParams.get("id"), url.searchParams.get("search") === "1"));
  } catch {
    return Response.json({ status: "error", message: "Your Wrapped could not be loaded. Please try again." }, { status: 503 });
  }
}
