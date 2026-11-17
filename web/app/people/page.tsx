import { Suspense } from "react";
import { PeoplePage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";
export default function Page() { return <Suspense fallback={<RouteLoading />}><PeoplePage /></Suspense>; }
