import Link from "next/link";
import { Cloth } from "@/components/Cloth";

const LINKS = [["Privacy", "/privacy"], ["Terms", "/terms"], ["Help", "/questions"]] as const;

/** The form on one side, the cloth on the other; on a phone the cloth is a strip on top. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-[minmax(460px,5fr)_7fr]">
      <div className="order-2 flex flex-1 flex-col bg-surface px-6 py-8 sm:px-12 lg:order-1">
        <main className="mx-auto my-auto w-full max-w-md py-6">{children}</main>
        <nav aria-label="About this site" className="mx-auto flex w-full max-w-md gap-6">
          {LINKS.map(([label, href]) => <Link key={href} href={href} className="py-1 text-ink-soft hover:text-ink hover:underline">{label}</Link>)}
        </nav>
      </div>
      <Cloth className="relative order-1 flex h-36 items-center justify-center overflow-hidden bg-[#07332B] text-[2.6rem] lg:sticky lg:top-0 lg:order-2 lg:h-svh lg:text-[clamp(4rem,6.4vw,9rem)]" />
    </div>
  );
}
