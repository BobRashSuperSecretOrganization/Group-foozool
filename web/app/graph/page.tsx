import { Suspense } from "react";
import { GraphPage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";
export default function Page() { return <Suspense fallback={<RouteLoading />}><GraphPage /></Suspense>; }
