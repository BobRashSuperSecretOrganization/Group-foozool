import { Suspense } from "react";
import { SongsPage } from "../dashboard";
export default function Page() { return <Suspense fallback={<p>Loading…</p>}><SongsPage /></Suspense>; }
