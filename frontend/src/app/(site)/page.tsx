import { BreakIt } from "@/features/landing/BreakIt";
import { Choose } from "@/features/landing/Choose";
import { Day } from "@/features/landing/Day";
import { Hero } from "@/features/landing/Hero";
import { Loom } from "@/features/landing/Loom";
import { BigLink, TwoWidths } from "@/features/landing/parts";
import { Yours } from "@/features/landing/Yours";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Loom />
      <BreakIt />
      <Choose />
      <Day />
      <Yours />
      <section className="bg-[#07332B] px-5 pb-10 pt-24 text-center text-white sm:px-10 sm:pt-36">
        <TwoWidths narrow="Let go of" wide="the spreadsheet" className="text-[9vw] sm:text-[clamp(2.4rem,9vw,10rem)]" />
        <p className="mx-auto mt-8 max-w-lg text-lg text-white/85">
          Start with an invented college and look around, or bring your own list of teachers and rooms.
        </p>
        <div className="mt-8"><BigLink href="/sign-up" dark>Create your college</BigLink></div>
      </section>
    </>
  );
}
