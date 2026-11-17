import { Suspense } from "react";
import { TheoryPage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";
export default function Page() { return <Suspense fallback={<RouteLoading />}><TheoryPage /></Suspense>; }
