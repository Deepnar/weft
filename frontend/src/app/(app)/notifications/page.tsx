"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { timeAgo } from "@/lib/days";
import { useNotifications } from "@/hooks/use-resources";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { data, error, refetch } = useNotifications();
  const read = useMutation({
    mutationFn: (id?: number) => apiPost(id ? `/api/v1/notifications/${id}/read` : "/api/v1/notifications/read-all"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const unread = data?.some((n) => !n.is_read);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" actions={unread && <Button variant="outline" onClick={() => read.mutate(undefined)}>Mark all as read</Button>} />
      {error ? <ErrorBanner message={error.message} onRetry={refetch} /> : !data ? <Skeleton className="h-64" /> : data.length === 0 ? (
        <EmptyState title="Nothing new" body="You get a message here when a timetable is published or changed." />
      ) : (
        <ul className="panel divide-y">
          {data.map((n) => (
            <li key={n.id} className="flex items-start gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className={n.is_read ? "" : "font-semibold"}>{n.title}{!n.is_read && <span className="sr-only"> (new)</span>}</p>
                {n.body && <p className="text-ink-soft">{n.body}</p>}
                <p className="mt-0.5 text-sm text-ink-faint">{timeAgo(n.created_at)}</p>
              </div>
              {!n.is_read && <Button variant="ghost" size="sm" onClick={() => read.mutate(n.id)}>Mark as read</Button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
