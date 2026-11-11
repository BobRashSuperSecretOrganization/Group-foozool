import { Suspense } from "react";
import { EventsPage } from "../dashboard";
export default function Page() { return <Suspense fallback={<p>Loading…</p>}><EventsPage /></Suspense>; }
