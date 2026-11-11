import { Suspense } from "react";
import { PeoplePage } from "../dashboard";
export default function Page() { return <Suspense fallback={<p>Loading…</p>}><PeoplePage /></Suspense>; }
