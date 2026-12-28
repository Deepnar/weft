"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { ImportError, uploadCsv } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type ImportKind = "rooms" | "faculty" | "groups" | "subjects" | "assignments";

interface Column {
  name: string;
  about: string;
  optional?: boolean;
}

/** What each file holds, with two rows to start from. */
const FILES: Record<ImportKind, { columns: Column[]; example: string[] }> = {
  rooms: {
    columns: [
      { name: "name", about: "Room 101" },
      { name: "room_code", about: "A short code, used once" },
      { name: "room_type", about: "CLASSROOM, LAB, SEMINAR_HALL or AUDITORIUM" },
      { name: "capacity", about: "Seats" },
      { name: "building", about: "Name of the building", optional: true },
      { name: "floor", about: "A number", optional: true },
    ],
    example: ["Room 101,A101,CLASSROOM,60,Main,1", "Computer lab 1,L1,LAB,30,Main,2"],
  },
  faculty: {
    columns: [
      { name: "name", about: "Full name" },
      { name: "email", about: "The one they will sign in with" },
      { name: "department", about: "Computer Science" },
      { name: "max_hours_per_week", about: "Most hours a week, 20 if left out", optional: true },
      { name: "max_hours_per_day", about: "Most hours a day, 5 if left out", optional: true },
    ],
    example: ["Ana Example,ana@college.example,Computer Science,18,4", "Ben Example,ben@college.example,Computer Science,18,4"],
  },
  groups: {
    columns: [
      { name: "name", about: "CS-2A" },
      { name: "group_type", about: "DIVISION for a class" },
      { name: "department", about: "Computer Science" },
      { name: "year", about: "1 to 4", optional: true },
      { name: "semester", about: "A number", optional: true },
      { name: "strength", about: "How many students" },
    ],
    example: ["CS-2A,DIVISION,Computer Science,2,3,60", "CS-2B,DIVISION,Computer Science,2,3,60"],
  },
  subjects: {
    columns: [
      { name: "name", about: "Algorithms" },
      { name: "subject_code", about: "A short code, used once" },
      { name: "department", about: "Computer Science" },
      { name: "semester", about: "A number" },
      { name: "hours_per_week", about: "A number" },
      { name: "requires_lab", about: "true or false", optional: true },
    ],
    example: ["Algorithms,CS201,Computer Science,3,4,false", "Algorithms lab,CS201L,Computer Science,3,2,true"],
  },
  assignments: {
    columns: [
      { name: "class", about: "Its name, as on the Classes page" },
      { name: "subject_code", about: "As on the Subjects page" },
      { name: "teacher_email", about: "As on the Teachers page", optional: true },
      { name: "weekly_hours", about: "The subject's own hours if left out", optional: true },
      { name: "batch", about: "1, 2, … when only part of the class is taught", optional: true },
      { name: "lab_period", about: "Batches with the same number have their labs at the same time", optional: true },
    ],
    example: ["CS-2A,CS201,ana@college.example,4,,", "CS-2A,CS201L,ben@college.example,2,1,1"],
  },
};

/** Fill a list from a spreadsheet. Either every row goes in, or none. */
export function ImportSheet({ kind, title }: { kind: ImportKind; title: string }) {
  const { columns, example } = FILES[kind];
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const send = useMutation({
    mutationFn: (file: File) => uploadCsv(`/api/v1/import/${kind}`, file),
    onSuccess: ({ inserted }) => {
      toast.success(`${inserted} added`);
      queryClient.invalidateQueries();
      setOpen(false);
    },
  });
  const rows = send.error instanceof ImportError ? send.error.rows : [];
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent([columns.map((c) => c.name).join(","), ...example, ""].join("\r\n"))}`;

  return (
    <Sheet open={open} onOpenChange={(next) => { setOpen(next); if (next) send.reset(); }}>
      <SheetTrigger asChild><Button variant="outline"><FileUp className="h-4 w-4" /> Import</Button></SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>Import {title}</SheetTitle>
          <SheetDescription>From Excel or Google Sheets, saved as CSV. Nothing is added unless every row is right.</SheetDescription>
        </SheetHeader>
        <a href={template} download={`${kind}.csv`} className="link">Download an example file</a>
        <table className="mt-4 w-full text-sm">
          <caption className="sr-only">Columns of the file</caption>
          <thead className="sr-only"><tr><th>Column</th><th>Holds</th></tr></thead>
          <tbody>
            {columns.map((c) => (
              <tr key={c.name} className="border-t align-top">
                <th scope="row" className="py-2 pr-4 text-left font-semibold">{c.name}</th>
                <td className="py-2 text-ink-soft">{c.about}{c.optional && " (optional)"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <label className="mt-6 flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input px-6 py-8 text-center font-medium hover:bg-canvas has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
          <Upload className="h-5 w-5" aria-hidden />
          {send.isPending ? "Reading the file" : "Choose a CSV file"}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={send.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Emptied, so the same file can be chosen again once it is corrected.
              e.target.value = "";
              if (file) send.mutate(file);
            }}
          />
        </label>
        {send.error && (
          <div className="mt-4 space-y-3">
            <ErrorBanner message={rows.length ? `Nothing was added. ${rows.length === 1 ? "One row needs" : `${rows.length} rows need`} a correction.` : send.error.message} />
            {rows.length > 0 && (
              <ol className="max-h-72 divide-y overflow-y-auto rounded-md border text-sm" tabIndex={0} aria-label="Rows to correct">
                {rows.map((r, i) => <li key={i} className="flex gap-3 px-3 py-2"><span className="w-16 shrink-0 font-semibold">{r.row ? `Row ${r.row}` : "File"}</span>{r.error}</li>)}
              </ol>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
