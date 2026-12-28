"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ResourcePage } from "@/components/ResourcePage";
import { SortableHeader } from "@/components/ui/data-table";
import { useOverview, useRooms } from "@/hooks/use-resources";
import type { Room } from "@/lib/types";

const TYPES = [
  { value: "CLASSROOM", label: "Classroom" },
  { value: "LAB", label: "Lab" },
  { value: "SEMINAR_HALL", label: "Seminar hall" },
  { value: "AUDITORIUM", label: "Auditorium" },
  { value: "CUSTOM", label: "Other" },
];

const COLUMNS: ColumnDef<Room, unknown>[] = [
  { accessorKey: "room_code", header: ({ column }) => <SortableHeader column={column}>Code</SortableHeader>, cell: ({ row }) => <span className="font-semibold">{row.original.room_code}</span> },
  { accessorKey: "name", header: "Name" },
  { accessorKey: "room_type", header: "Kind", cell: ({ row }) => TYPES.find((t) => t.value === row.original.room_type)?.label },
  { accessorKey: "building", header: "Building" },
  { accessorKey: "capacity", header: "Seats", meta: { align: "right" } },
  {
    id: "equipment",
    header: "Equipment",
    cell: ({ row }) => [row.original.has_projector && "Projector", row.original.has_ac && "Air conditioning"].filter(Boolean).join(", "),
  },
];

export default function RoomsPage() {
  const buildings = useOverview().data?.buildings ?? [];
  return (
    <ResourcePage<Room>
      title="Rooms"
      noun="room"
      intro="Where classes can be held."
      endpoint="/api/v1/rooms"
      nameKey="room_code"
      query={useRooms}
      columns={COLUMNS}
      filters={[
        { name: "room_type", label: "Kind", options: TYPES },
        { name: "building", label: "Building", options: buildings.map((b) => ({ value: b, label: b })) },
        { name: "min_capacity", label: "Seats", options: ["40", "60", "80"].map((n) => ({ value: n, label: `${n} or more` })) },
      ]}
      fields={[
        { name: "room_code", label: "Code", type: "text", required: true },
        { name: "name", label: "Name", type: "text", required: true },
        { name: "room_type", label: "Kind", type: "select", options: TYPES, required: true, initial: "CLASSROOM" },
        { name: "capacity", label: "Seats", type: "number", required: true, min: 1, initial: 60 },
        { name: "building", label: "Building", type: "text", suggestions: buildings },
        { name: "floor", label: "Floor", type: "number" },
        { name: "has_projector", label: "Projector", type: "switch" },
        { name: "has_ac", label: "Air conditioning", type: "switch" },
      ]}
    />
  );
}
