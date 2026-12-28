"use client";

import { useSiteOptions } from "@/hooks/use-resources";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";

const amount = (n: number) => (n ? n.toLocaleString("en") : "No limit");

/** Read from the server, so this page cannot promise something else. */
export function LimitsTable() {
  const { data, error, refetch } = useSiteOptions();
  if (error) return <ErrorBanner message={error.message} onRetry={refetch} />;
  if (!data) return <Skeleton className="h-48" />;
  const rows = [
    ["Plans a day, for one college", amount(data.plans_per_day)],
    ["Records of one kind, such as rooms or teachers", amount(data.max_records)],
    ["Accounts", "No limit"],
    ["Options in one plan", "Up to 3"],
    ["Time you stay signed in", "12 hours"],
    ["New colleges", data.sign_up ? "Open to everyone" : "Closed"],
  ];
  return (
    <table className="w-full text-left">
      <thead className="sr-only"><tr><th>What</th><th>Limit</th></tr></thead>
      <tbody>
        {rows.map(([what, limit]) => (
          <tr key={what} className="border-t">
            <th scope="row" className="py-3 pr-6 font-normal">{what}</th>
            <td className="py-3 text-right font-semibold text-ink">{limit}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
