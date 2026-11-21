import type { ReactNode } from "react";

export function DataTable({ headers, children, caption }: { headers: string[]; children: ReactNode; caption?: string }) {
  return <div className="data-table-wrap"><table className="data-table"><caption>{caption}</caption><thead><tr>{headers.map(header => <th key={header}>{header.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
