"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/hooks/use-resources";
import { Button } from "@/components/ui/button";

export function NotificationsBell() {
  const unread = useUnreadCount().data?.unread ?? 0;
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span aria-hidden className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[11px] font-semibold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}
