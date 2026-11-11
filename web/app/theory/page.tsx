import { Suspense } from "react";
import { TheoryPage } from "../dashboard";
export default function Page() { return <Suspense fallback={<p>Loading…</p>}><TheoryPage /></Suspense>; }
