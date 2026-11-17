import { Suspense } from "react";
import { EventsPage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";
export default function Page() { return <Suspense fallback={<RouteLoading />}><EventsPage /></Suspense>; }
