import Link from "next/link";
import { HELP_PAGES, ISSUES, LEGAL_PAGES, REPO } from "@/lib/site";

const COLUMNS = [
  { title: "Weft", links: [{ label: "How it works", href: "/#loom" }, { label: "Create your college", href: "/sign-up" }, { label: "Sign in", href: "/login" }] },
  { title: "Help", links: HELP_PAGES },
  { title: "Legal", links: LEGAL_PAGES },
  { title: "Open source", links: [{ label: "Source on GitHub", href: REPO }, { label: "Report a problem", href: ISSUES }, { label: "Licence", href: `${REPO}/blob/main/LICENSE` }] },
];

/** The foot of every public page, on a name woven as wide as the page. */
export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-[#07332B] text-white">
      <nav aria-label="All pages" className="grid grid-cols-2 gap-x-6 gap-y-10 px-5 pt-16 sm:px-10 md:grid-cols-4">
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <h2 className="font-bold">{c.title}</h2>
            <ul className="mt-3">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="on-dark inline-block py-1.5 text-white/80 hover:text-white hover:underline">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <p className="px-5 pt-14 text-white/75 sm:px-10">Made by one person, for every timetable office. MIT licence.</p>
      <p aria-hidden className="woven-name big select-none whitespace-nowrap text-center">Weft</p>
    </footer>
  );
}
