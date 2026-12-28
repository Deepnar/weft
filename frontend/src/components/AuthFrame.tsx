import { Logo } from "@/components/Logo";

/** The brand greens, with a little yellow and blue thread. */
const THREADS = ["#0C4A3E", "#7FBBA8", "#CFE2DC", "#2E8B6F", "#A9CFC2", "#E3EFEB", "#1C6B58", "#F0C24B", "#CFE2DC", "#5F86B8", "#7FBBA8"];
const CLASSES = 18;
const DAYS = 5;
const HOURS = 7;

/** An invented week: labs of two hours, single lectures, now and then an early finish. */
function week(row: number): (number | null)[][] {
  return Array.from({ length: DAYS }, (_, day) => {
    const hours: (number | null)[] = [];
    const lab = (row * 3 + day * 2) % 4;
    while (hours.length < HOURS) {
      const at = hours.length;
      const subject = (row * 5 + day * 7 + at * (3 + (row % 3))) % THREADS.length;
      const early = at === HOURS - 1 && (row + day) % 3 === 0;
      hours.push(early ? null : subject);
      if (at === lab && hours.length < HOURS) hours.push(subject);
    }
    return hours;
  });
}

/** The two halves of the sign-in pages: the form, and a college's week as woven bands. */
export function AuthFrame({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(420px,5fr)_7fr]">
      <main className="flex flex-col bg-surface px-6 py-8 sm:px-12">
        <Logo />
        <div className="my-auto w-full max-w-sm py-12">
          <h1 className="display text-4xl leading-tight">{title}</h1>
          {intro && <p className="mt-3 text-lg text-ink-soft">{intro}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
      <div aria-hidden className="hidden overflow-hidden bg-canvas p-3 lg:flex lg:flex-col lg:gap-2">
        {Array.from({ length: CLASSES }, (_, row) => (
          <div key={row} className="flex flex-1 gap-3 motion-safe:animate-weave-across" style={{ animationDelay: `${row * 20}ms` }}>
            {week(row).map((day, d) => (
              <div key={d} className="flex flex-1">
                {day.map((s, h) => (
                  <span
                    key={h}
                    className={h > 0 && s != null && day[h - 1] !== s ? "flex-1 border-l-2 border-canvas" : "flex-1"}
                    style={s == null ? undefined : { background: THREADS[s] }}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
