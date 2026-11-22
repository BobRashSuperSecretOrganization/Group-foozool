import { Suspense } from "react";
import { SearchResultsPage } from "../dashboard";
import { RouteLoading } from "../../components/feedback/route-loading";

export default function Page() {
  return <Suspense fallback={<RouteLoading />}><SearchResultsPage /></Suspense>;
}
