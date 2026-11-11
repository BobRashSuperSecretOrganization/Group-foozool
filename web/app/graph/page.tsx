import { Suspense } from "react";
import { GraphPage } from "../dashboard";
export default function Page() { return <Suspense fallback={<p>Loading…</p>}><GraphPage /></Suspense>; }
