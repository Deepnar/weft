"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ResourcePage } from "@/components/ResourcePage";
import { SortableHeader } from "@/components/ui/data-table";
import { useOverview, useSubjects } from "@/hooks/use-resources";
import type { Subject } from "@/lib/types";

const SEMESTERS = Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` }));

const COLUMNS: ColumnDef<Subject, unknown>[] = [
  { accessorKey: "name", header: ({ column }) => <SortableHeader column={column}>Name</SortableHeader>, cell: ({ row }) => <span className="font-semibold">{row.original.name}</span> },
  { accessorKey: "subject_code", header: "Code", cell: ({ row }) => <span className="narrow">{row.original.subject_code}</span> },
  { accessorKey: "department", header: "Department" },
  { accessorKey: "semester", header: "Semester", meta: { align: "right" } },
  { accessorKey: "hours_per_week", header: "Hours a week", meta: { align: "right" } },
  { accessorKey: "requires_lab", header: "Taught in", cell: ({ row }) => (row.original.requires_lab ? "Lab" : "Classroom") },
];

export default function SubjectsPage() {
  const departments = useOverview().data?.departments ?? [];
  return (
    <ResourcePage<Subject>
      title="Subjects"
      noun="subject"
      intro="What is taught, and for how many hours."
      endpoint="/api/v1/subjects"
      nameKey="name"
      query={useSubjects}
      columns={COLUMNS}
      filters={[
        { name: "department", label: "Department", options: departments.map((d) => ({ value: d, label: d })) },
        { name: "semester", label: "Semester", options: SEMESTERS },
        { name: "requires_lab", label: "Taught in", options: [{ value: "true", label: "Lab" }, { value: "false", label: "Classroom" }] },
      ]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "subject_code", label: "Code", type: "text", required: true },
        { name: "department", label: "Department", type: "text", required: true, suggestions: departments },
        { name: "semester", label: "Semester", type: "number", required: true, min: 1, initial: 1 },
        { name: "hours_per_week", label: "Hours a week", type: "number", required: true, min: 1, initial: 3 },
        { name: "requires_lab", label: "Needs a lab", type: "switch" },
      ]}
    />
  );
}
