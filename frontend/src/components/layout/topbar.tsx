"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleHelp, CircleUser, LogOut, Menu } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { homeFor, ROLE_LABELS, type Role } from "@/lib/roles";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NavBar, NavList } from "./nav";
import { NotificationsBell } from "./NotificationsBell";

export function Topbar() {
  const { me, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!me) return null;

  return (
    <header className="sticky top-0 z-30 border-b bg-surface print:hidden">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-3 px-3 sm:px-8">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu className="h-5 w-5" />
        </Button>
        <Link href={homeFor(me.role)} aria-label="Weft, home" className="flex lg:mr-6"><Logo /></Link>
        <NavBar role={me.role} />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="flex w-72 flex-col bg-surface px-0 pt-6">
            <SheetTitle className="px-6 pb-5"><Logo /></SheetTitle>
            <SheetDescription className="sr-only">Pages you can open</SheetDescription>
            <NavList role={me.role} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="ml-auto flex items-center gap-2">
          <NotificationsBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-11 px-2 text-left font-normal" aria-label={`${me.name}, your account`}>
                <span className="hidden sm:block">
                  <span className="block text-sm font-semibold leading-tight">{me.name}</span>
                  <span className="block text-xs leading-tight text-ink-soft">{me.college}</span>
                </span>
                <CircleUser className="h-5 w-5 sm:hidden" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <p className="border-b px-2 pb-2 pt-1 text-sm">
                <span className="block break-words font-semibold">{me.college}</span>
                <span className="text-ink-soft">{ROLE_LABELS[me.role as Role] ?? me.role}</span>
              </p>
              <DropdownMenuItem onSelect={() => router.push("/account")}>
                <CircleUser className="mr-2 h-4 w-4" /> Your account
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/guide")}>
                <CircleHelp className="mr-2 h-4 w-4" /> Guide
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { logout(); router.push("/login"); }}>
                <LogOut className="mr-2 h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
