import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";
import { REPO } from "@/lib/site";

export const metadata: Metadata = { title: "About", description: "Why Weft exists, where the name comes from and how its timetable planner is made." };

export default function AboutPage() {
  return (
    <Reading
      path="/about"
      narrow="The thread"
      wide="that crosses"
      lead="In a loom, the warp is held tight and the weft is the thread that crosses it, over and under, until there is cloth."
      sections={[
        {
          id: "name", title: "Why the name",
          body: (
            <p>
              The hours of a week are the warp. They are fixed. Each class is a thread that has to find its way through them,
              around every teacher and room the other threads already use. Pull one, and the others feel it. That is why Weft
              plans a whole college together and not one class at a time.
            </p>
          ),
        },
        {
          id: "how", title: "How it plans",
          body: (
            <>
              <p>
                It first places what is hardest to place, such as labs with several batches. Then it goes on improving the week:
                it takes lessons out, tries other hours, and keeps what is better for the people in it. It never keeps a clash.
              </p>
              <p>
                There is no language model in it and nothing is sent to one. The same rules give the same kind of week, and
                every refusal has a reason you can read.
              </p>
            </>
          ),
        },
        {
          id: "who", title: "Who makes it",
          body: (
            <p>
              One person, in the open. The <a href={REPO} className="link">code</a>, the{" "}
              <a href={`${REPO}/blob/main/documentation/design-decisions.md`} className="link">decisions behind it</a> and{" "}
              <a href={`${REPO}/blob/main/documentation/roadmap.md`} className="link">what is still missing</a> are all public.
            </p>
          ),
        },
      ]}
    />
  );
}
