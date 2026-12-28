import type { Metadata } from "next";
import Link from "next/link";
import { StructuredData, textOf } from "@/components/site/StructuredData";
import { Reading } from "@/components/site/Reading";
import { ISSUES } from "@/lib/site";

export const metadata: Metadata = { title: "Questions and answers", description: "What Weft costs, whether lessons can clash, how labs in batches work, and how teachers and students sign in." };

const GROUPS: { title: string; items: [string, React.ReactNode][] }[] = [
  {
    title: "Before you start",
    items: [
      ["What does it cost?", "Nothing. There is no paid version. The code is open under the MIT licence."],
      ["Does it work for a school?", "Yes, if classes stay together and have set hours. The words are those of a college: departments, semesters, lab batches."],
      ["How large can a college be?", <>The planner is tested with 21 classes of a real college, planned together. This site also has its own <Link href="/limits" className="link">limits</Link>.</>],
      ["Can I try it without typing anything in?", "Yes. Choose the example when you create your college. It has 18 classes and can be planned at once."],
    ],
  },
  {
    title: "Planning",
    items: [
      ["Can two lessons ever clash?", "Not in what Weft plans. No teacher, room or class gets two lessons at the same time, and that includes timetables you published earlier."],
      ["What if a lesson does not fit?", "It is listed next to the plan, with what stood in its way: a full room, a busy teacher or one of your rules. The rest of the plan is still complete."],
      ["Can I move lessons myself?", "Yes. Open a timetable, pick a lesson and choose a new hour, room or teacher. Weft refuses a move that causes a clash and says why."],
      ["Can some classes keep their timetable while others are planned again?", "Yes. Choose the classes to plan. Published timetables of the others are kept free of clashes with the new ones."],
      ["Do labs in batches work?", "Yes. Batches of one class can be in different labs at the same time, each with its own teacher."],
    ],
  },
  {
    title: "Accounts",
    items: [
      ["How do teachers get in?", "An administrator makes their account on the Accounts page, with the email that is in the list of teachers. They then see their own week."],
      ["How do students get in?", "With the link on the Accounts page. They make an account and choose their class. Replace the link if it reaches the wrong people."],
      ["I forgot my password", <>Use <Link href="/forgot-password" className="link">this page</Link>. Where the site sends no email, an administrator of your college can give you a new one.</>],
      ["Can one email be in two colleges?", "No. Signing in asks only for an email, so each email belongs to one college."],
    ],
  },
  {
    title: "Your data",
    items: [
      ["Who sees what I enter?", <>The people of your own college, as far as their role allows. Other colleges see nothing. The <Link href="/privacy" className="link">privacy page</Link> says it in full.</>],
      ["Can I take my data with me?", "Yes. The settings have a button that downloads everything as one file."],
      ["How do I leave?", "An administrator deletes the college in the settings. Every account, list and timetable goes with it, at once."],
    ],
  },
];

export default function QuestionsPage() {
  return (
    <Reading path="/questions" narrow="You asked." wide="Answers" lead={<>Something missing? <a href={ISSUES} className="link">Ask it on GitHub</a>.</>}>
      <StructuredData
        data={{
          "@type": "FAQPage",
          mainEntity: GROUPS.flatMap((g) => g.items).map(([name, answer]) => (
            { "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text: textOf(answer) } }
          )),
        }}
      />
      {GROUPS.map((g) => (
        <section key={g.title} className="mb-12">
          <h2>{g.title}</h2>
          <div className="divide-y border-y">
            {g.items.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {question}
                  <span aria-hidden className="relative h-4 w-4 shrink-0 before:absolute before:inset-x-0 before:top-[7px] before:h-0.5 before:bg-primary after:absolute after:inset-y-0 after:left-[7px] after:w-0.5 after:bg-primary group-open:after:hidden" />
                </summary>
                <p className="pb-5">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </Reading>
  );
}
