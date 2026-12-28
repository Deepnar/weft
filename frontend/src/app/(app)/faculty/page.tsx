"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ResourcePage } from "@/components/ResourcePage";
import { SortableHeader } from "@/components/ui/data-table";
import { useFaculty, useOverview } from "@/hooks/use-resources";
import type { Faculty } from "@/lib/types";

const COLUMNS: ColumnDef<Faculty, unknown>[] = [
  { accessorKey: "name", header: ({ column }) => <SortableHeader column={column}>Name</SortableHeader>, cell: ({ row }) => <span className="font-semibold">{row.original.name}</span> },
  { accessorKey: "department", header: "Department" },
  { accessorKey: "email", header: "Email" },
  { accessorKey: "max_hours_per_day", header: "Most hours a day", meta: { align: "right" } },
  { accessorKey: "max_hours_per_week", header: "Most hours a week", meta: { align: "right" } },
];

export default function TeachersPage() {
  const departments = useOverview().data?.departments ?? [];
  return (
    <ResourcePage<Faculty>
      title="Teachers"
      noun="teacher"
      intro="Everyone who can be given a class."
      endpoint="/api/v1/faculty"
      nameKey="name"
      query={useFaculty}
      columns={COLUMNS}
      filters={[{ name: "department", label: "Department", options: departments.map((d) => ({ value: d, label: d })) }]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true, hint: "They see their own week when they sign in with this address." },
        { name: "department", label: "Department", type: "text", required: true, suggestions: departments },
        { name: "max_hours_per_day", label: "Most hours a day", type: "number", required: true, min: 1, initial: 5 },
        { name: "max_hours_per_week", label: "Most hours a week", type: "number", required: true, min: 1, initial: 20 },
      ]}
    />
  );
}
