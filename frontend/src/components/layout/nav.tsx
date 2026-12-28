"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { navFor, type NavItem } from "@/lib/roles";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function useIsCurrent() {
  const pathname = usePathname();
  return (item: NavItem) => pathname === item.path || pathname.startsWith(`${item.path}/`);
}

/** The bar's links: the daily pages in the open, the rest in two small menus. */
export function NavBar({ role }: { role: string }) {
  const isCurrent = useIsCurrent();
  const look = (active: boolean) =>
    cn(
      "relative flex h-16 items-center gap-1 px-3.5 text-[15px] font-medium transition-colors",
      active
        ? "text-ink after:absolute after:inset-x-3.5 after:bottom-0 after:h-[3px] after:bg-primary"
        : "text-ink-soft hover:text-ink",
    );
  return (
    <nav aria-label="Main" className="hidden items-center lg:flex">
      {navFor(role).map(({ group, items }) =>
        group === null ? (
          items.map((item) => (
            <Link key={item.path} href={item.path} aria-current={isCurrent(item) ? "page" : undefined} className={look(isCurrent(item))}>
              {item.label}
            </Link>
          ))
        ) : (
          <DropdownMenu key={group} modal={false}>
            <DropdownMenuTrigger className={look(items.some(isCurrent))}>
              {group} <ChevronDown className="h-4 w-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-52 p-1.5">
              {items.map((item) => (
                <DropdownMenuItem key={item.path} asChild className="h-10 cursor-pointer px-3 text-[15px]">
                  <Link href={item.path} aria-current={isCurrent(item) ? "page" : undefined} className={cn(isCurrent(item) && "font-semibold")}>
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      )}
    </nav>
  );
}

/** Every link at once, for the menu on phones. */
export function NavList({ role, onNavigate }: { role: string; onNavigate: () => void }) {
  const isCurrent = useIsCurrent();
  return (
    <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
      {navFor(role).map(({ group, items }) => (
        <div key={group ?? "main"}>
          {group && <p className="px-3 pb-1 text-sm text-ink-faint">{group}</p>}
          <ul>
            {items.map((item) => (
              <li key={item.path}>
                <Link
                  href={item.path}
                  onClick={onNavigate}
                  aria-current={isCurrent(item) ? "page" : undefined}
                  className={cn("flex min-h-11 items-center rounded-md px-3", isCurrent(item) ? "bg-accent font-semibold text-accent-foreground" : "text-ink-soft")}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
