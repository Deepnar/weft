"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ResourcePage } from "@/components/ResourcePage";
import { SortableHeader } from "@/components/ui/data-table";
import { useGroups, useOverview } from "@/hooks/use-resources";
import type { StudentGroup } from "@/lib/types";

const TYPES = [
  { value: "DIVISION", label: "Class" },
  { value: "BATCH", label: "Batch" },
  { value: "YEAR", label: "Whole year" },
  { value: "DEPARTMENT", label: "Whole department" },
  { value: "CUSTOM", label: "Other" },
];
const YEARS = ["1", "2", "3", "4"].map((y) => ({ value: y, label: `Year ${y}` }));

const COLUMNS: ColumnDef<StudentGroup, unknown>[] = [
  { accessorKey: "name", header: ({ column }) => <SortableHeader column={column}>Name</SortableHeader>, cell: ({ row }) => <span className="font-semibold">{row.original.name}</span> },
  { accessorKey: "group_type", header: "Kind", cell: ({ row }) => TYPES.find((t) => t.value === row.original.group_type)?.label },
  { accessorKey: "department", header: "Department" },
  { accessorKey: "year", header: "Year", meta: { align: "right" } },
  { accessorKey: "semester", header: "Semester", meta: { align: "right" } },
  { accessorKey: "strength", header: "Students", meta: { align: "right" } },
];

export default function ClassesPage() {
  const departments = useOverview().data?.departments ?? [];
  return (
    <ResourcePage<StudentGroup>
      title="Classes"
      noun="class"
      intro="The groups of students who are taught together."
      endpoint="/api/v1/groups"
      nameKey="name"
      query={useGroups}
      columns={COLUMNS}
      filters={[
        { name: "department", label: "Department", options: departments.map((d) => ({ value: d, label: d })) },
        { name: "year", label: "Year", options: YEARS },
      ]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "group_type", label: "Kind", type: "select", options: TYPES, required: true, initial: "DIVISION" },
        { name: "department", label: "Department", type: "text", required: true, suggestions: departments },
        { name: "year", label: "Year", type: "number", min: 1 },
        { name: "semester", label: "Semester", type: "number", min: 1 },
        { name: "strength", label: "Students", type: "number", required: true, min: 0, initial: 60 },
        { name: "incharge_email", label: "Email of the class in-charge", type: "email", hint: "Gets a message when the timetable is published or changed." },
      ]}
    />
  );
}
