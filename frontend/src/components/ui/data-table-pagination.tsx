"use client";

import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface PaginationProps {
  total: number;
  page: number; // 0-based
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function DataTablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));

  if (total <= 10) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-ink-soft">
      <span>
        {page * pageSize + 1} to {Math.min(total, (page + 1) * pageSize)} of {total}
      </span>
      <div className="flex items-center gap-2">
        <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
          <SelectTrigger className="w-auto gap-2" aria-label="Rows on a page"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[10, 25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} rows</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => onPageChange(page - 1)} disabled={page <= 0}>Previous</Button>
        <Button variant="outline" onClick={() => onPageChange(page + 1)} disabled={page + 1 >= pages}>Next</Button>
      </div>
    </div>
  );
}
