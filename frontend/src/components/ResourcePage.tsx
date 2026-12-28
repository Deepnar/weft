"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiPost, apiPut, type ListParams } from "@/lib/api";
import { Confirm } from "@/components/Confirm";
import { ImportSheet, type ImportKind } from "@/components/ImportSheet";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";

export interface Option {
  value: string;
  label: string;
}

export interface Field {
  name: string;
  label: string;
  type: "text" | "email" | "number" | "select" | "switch";
  required?: boolean;
  options?: Option[];
  /** Offered while typing; anything else is still accepted. */
  suggestions?: string[];
  min?: number;
  hint?: string;
  /** The value a new record starts with. */
  initial?: string | number | boolean;
}

export interface Filter {
  name: string;
  label: string;
  options: Option[];
}

interface ResourcePageProps<T extends { id: number }> {
  title: string;
  /** What one record is called, in lower case. */
  noun: string;
  intro: string;
  endpoint: string;
  /** The field that names a record. */
  nameKey: keyof T & string;
  query: (params: ListParams) => UseQueryResult<{ rows: T[]; total: number }>;
  columns: ColumnDef<T, unknown>[];
  fields: Field[];
  filters?: Filter[];
}

type FormValues = Record<string, string | number | boolean>;
const ANY = "any";

export function ResourcePage<T extends { id: number }>(props: ResourcePageProps<T>) {
  return <Suspense><Inner {...props} /></Suspense>;
}

/** Search, filter, page through and edit one kind of record. The URL holds the view. */
function Inner<T extends { id: number }>({
  title, noun, intro, endpoint, nameKey, query, columns, fields, filters = [],
}: ResourcePageProps<T>) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const url = useSearchParams();
  const skip = Number(url.get("skip") ?? 0);
  const limit = Number(url.get("limit") ?? 25);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [search, setSearch] = useState(url.get("search") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Null when closed, a record to edit, or "new". */
  const [editing, setEditing] = useState<T | "new" | null>(null);

  function show(changes: Record<string, string | null>) {
    const next = new URLSearchParams(window.location.search);
    if (!("skip" in changes)) next.delete("skip");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  const active = Object.fromEntries(filters.flatMap((f) => (url.get(f.name) ? [[f.name, url.get(f.name)!]] : [])));
  const { data, isLoading, error, refetch } = query({
    ...active,
    skip,
    limit,
    search: url.get("search") ?? undefined,
    sort: sorting.length ? `${sorting[0].id}:${sorting[0].desc ? "desc" : "asc"}` : undefined,
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [endpoint.split("/").pop()] });
    queryClient.invalidateQueries({ queryKey: ["instances", "overview"] });
  };

  const remove = useMutation({
    mutationFn: (row: T) => apiDelete(`${endpoint}/${row.id}`),
    onSuccess: (_d, row) => { toast.success(`${row[nameKey]} removed`); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  const allColumns = useMemo<ColumnDef<T, unknown>[]>(() => [
    ...columns,
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: "right" },
      cell: ({ row: { original: row } }) => (
        <span className="inline-flex">
          <Button variant="ghost" size="icon" aria-label={`Edit ${row[nameKey]}`} onClick={() => setEditing(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Confirm
            trigger={<Button variant="ghost" size="icon" aria-label={`Remove ${row[nameKey]}`}><Trash2 className="h-4 w-4" /></Button>}
            title={`Remove ${row[nameKey]}?`}
            action="Remove"
            onConfirm={() => remove.mutate(row)}
          >
            It disappears from this list and from new plans. Timetables that already use it keep it.
          </Confirm>
        </span>
      ),
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [columns]);

  const filtered = Object.keys(active).length > 0 || url.get("search");
  return (
    <>
      <PageHeader title={title} actions={
        <>
          <ImportSheet kind={endpoint.split("/").pop() as ImportKind} title={title.toLowerCase()} />
          <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add {noun}</Button>
        </>
      }>
        {intro}
      </PageHeader>
      {error && <div className="mb-4"><ErrorBanner message={error.message} onRetry={refetch} /></div>}

      <div className="mb-4 flex flex-wrap gap-3">
        <Input
          type="search"
          className="w-full sm:w-64"
          aria-label={`Search ${title.toLowerCase()}`}
          placeholder="Search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => show({ search: e.target.value.trim() }), 250);
          }}
        />
        {filters.filter((f) => f.options.length > 1).map((f) => (
          <Select key={f.name} value={active[f.name] ?? ANY} onValueChange={(v) => show({ [f.name]: v === ANY ? null : v })}>
            <SelectTrigger className="w-auto min-w-40 gap-3" aria-label={f.label}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{f.label}: all</SelectItem>
              {f.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        ))}
      </div>

      <DataTable
        columns={allColumns}
        rows={data?.rows ?? []}
        totalCount={data?.total ?? 0}
        page={Math.floor(skip / limit)}
        pageSize={limit}
        onPageChange={(p) => show({ skip: String(p * limit) })}
        onPageSizeChange={(n) => show({ limit: String(n) })}
        sorting={sorting}
        onSortingChange={setSorting}
        loading={isLoading}
        emptyNode={
          filtered
            ? <EmptyState title="Nothing matches" body="Try another search or show all." />
            : <EmptyState title={`No ${title.toLowerCase()} yet`} action={<Button onClick={() => setEditing("new")}>Add {noun}</Button>} />
        }
      />

      <Sheet open={editing != null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {editing != null && (
            <RecordForm
              key={editing === "new" ? "new" : editing.id}
              fields={fields}
              record={editing === "new" ? null : editing}
              title={editing === "new" ? `Add ${noun}` : `Edit ${editing[nameKey]}`}
              onCancel={() => setEditing(null)}
              save={async (values) => {
                if (editing === "new") await apiPost(`${endpoint}/`, values);
                else await apiPut(`${endpoint}/${editing.id}`, { ...editing, ...values });
                toast.success("Saved");
                setEditing(null);
                refresh();
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function RecordForm({ fields, record, title, save, onCancel }: {
  fields: Field[];
  record: object | null;
  title: string;
  save: (values: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<FormValues>(() =>
    Object.fromEntries(fields.map((f) => [
      f.name,
      (record ? (record as FormValues)[f.name] : f.initial) ?? (f.type === "switch" ? false : ""),
    ])),
  );
  const submit = useMutation({
    mutationFn: () => save(Object.fromEntries(fields.map((f) => {
      const v = values[f.name];
      if (v === "") return [f.name, null];
      return [f.name, f.type === "number" ? Number(v) : v];
    }))),
  });
  const set = (name: string, value: string | boolean) => setValues((prev) => ({ ...prev, [name]: value }));

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
      <SheetHeader className="mb-6">
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription className="sr-only">Details</SheetDescription>
      </SheetHeader>
      <div className="space-y-4">
        {fields.map((f) => {
          const id = `field-${f.name}`;
          const value = values[f.name];
          if (f.type === "switch") {
            return (
              <div key={f.name} className="flex min-h-10 items-center justify-between">
                <Label htmlFor={id}>{f.label}</Label>
                <Switch id={id} checked={value === true} onCheckedChange={(v) => set(f.name, v)} />
              </div>
            );
          }
          return (
            <div key={f.name} className="space-y-1.5">
              <Label htmlFor={id}>{f.label}{!f.required && <span className="font-normal text-ink-faint"> (optional)</span>}</Label>
              {f.type === "select" ? (
                <Select value={String(value)} onValueChange={(v) => set(f.name, v)}>
                  <SelectTrigger id={id}><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent>
                    {f.options?.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id={id}
                  type={f.type}
                  required={f.required}
                  min={f.min}
                  list={f.suggestions && `${id}-list`}
                  value={String(value)}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )}
              {f.suggestions && <datalist id={`${id}-list`}>{f.suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
              {f.hint && <p className="text-sm text-ink-soft">{f.hint}</p>}
            </div>
          );
        })}
        {submit.error && <ErrorBanner message={submit.error.message} />}
      </div>
      <SheetFooter className="mt-8 gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={submit.isPending}>{submit.isPending ? "Saving" : "Save"}</Button>
      </SheetFooter>
    </form>
  );
}
