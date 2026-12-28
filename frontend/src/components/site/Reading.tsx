import Link from "next/link";
import { HELP_PAGES, LEGAL_PAGES } from "@/lib/site";
import { TwoWidths } from "@/features/landing/parts";

export interface Section {
  id: string;
  title: string;
  body: React.ReactNode;
}

/** A page to read: its title across the page, its siblings at the side. */
export function Reading({ path, narrow, wide, lead, changed, sections, children }: {
  path: string;
  /** The title, split over the two widths. */
  narrow: string;
  wide: string;
  lead: React.ReactNode;
  /** When a text people agree to last changed. */
  changed?: string;
  sections?: Section[];
  children?: React.ReactNode;
}) {
  const siblings = LEGAL_PAGES.some((p) => p.href === path) ? LEGAL_PAGES : HELP_PAGES;
  return (
    <>
      <div className="px-5 pb-10 pt-12 sm:px-10 sm:pb-14 sm:pt-20">
        <TwoWidths as="h1" narrow={narrow} wide={wide} className="text-[clamp(1.75rem,8.6vw,2.6rem)] sm:text-[clamp(3rem,8.2vw,9rem)]" />
        <div className="mt-6 max-w-3xl text-xl leading-relaxed text-ink-soft sm:mt-8 sm:text-2xl sm:leading-relaxed">{lead}</div>
        {changed && <p className="mt-4 text-ink-soft">Last changed on {changed}</p>}
      </div>
      <div aria-hidden className="ribbon" />
      <div className="grid gap-x-16 gap-y-10 bg-surface px-5 py-12 sm:px-10 sm:py-20 lg:grid-cols-[15rem_minmax(0,46rem)] xl:gap-x-28">
        <nav aria-label={siblings === LEGAL_PAGES ? "Legal pages" : "Help pages"} className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {siblings.map((p) => (
              <li key={p.href}>
                <Link
                  href={p.href}
                  aria-current={p.href === path ? "page" : undefined}
                  className="block rounded-md px-3 py-2 font-medium text-ink-soft hover:bg-canvas hover:text-ink aria-[current=page]:bg-accent aria-[current=page]:text-primary"
                >
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="reading min-w-0">
          {sections?.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 border-t py-8 first:border-0 first:pt-0">
              <h2>{s.title}</h2>
              {s.body}
            </section>
          ))}
          {children}
        </div>
      </div>
    </>
  );
}
