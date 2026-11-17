import { Suspense } from "react";
import { SongsPage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";
export default function Page() { return <Suspense fallback={<RouteLoading />}><SongsPage /></Suspense>; }
