import type { Metadata } from "next";
import Link from "next/link";
import { Reading, type Section } from "@/components/site/Reading";

export const metadata: Metadata = { title: "Guide: make a college timetable", description: "Set up departments, teachers, rooms and classes, plan every timetable at once, compare the options and publish one." };

const SECTIONS: Section[] = [
  {
    id: "first-look", title: "1. Look around",
    body: (
      <p>
        <Link href="/sign-up" className="link">Create your college</Link> with the example. You get an invented one with 18
        classes, already set up. Open <strong>Plan</strong>, press the button, and see what comes out. Nothing you do there
        can break anything.
      </p>
    ),
  },
  {
    id: "your-data", title: "2. Bring your own data",
    body: (
      <>
        <p>Start with an empty college. Fill these lists, by hand or with <strong>Import</strong> from a spreadsheet:</p>
        <ol>
          <li><strong>Rooms</strong>, with their seats and whether they are labs.</li>
          <li><strong>Teachers</strong>, with the most hours they teach in a day and a week.</li>
          <li><strong>Subjects</strong>, with their hours a week.</li>
          <li><strong>Classes</strong>, with their number of students.</li>
          <li><strong>Who teaches what</strong>: which teacher gives which subject to which class. This is what gets planned.</li>
        </ol>
        <p>Each import page has an example file. If a row is wrong, it says which one and why, and nothing is added.</p>
      </>
    ),
  },
  {
    id: "hours", title: "3. Set the hours",
    body: (
      <p>
        On <strong>Class setups</strong>, press <strong>Set up all classes</strong>. Say which days you teach, when each hour
        starts and where the break is. A class with other hours can be changed on its own page afterwards.
      </p>
    ),
  },
  {
    id: "rules", title: "4. Say what matters",
    body: (
      <>
        <p>
          Nobody is ever in two places, and no room is ever used twice. That is built in. The rest is yours to decide on
          the <strong>Rules</strong> page.
        </p>
        <ul>
          <li><strong>Must hold:</strong> for example no lessons on Friday afternoon, or one lab a day at most.</li>
          <li><strong>Nice to have:</strong> for example few free hours for teachers. These rank the options.</li>
        </ul>
      </>
    ),
  },
  {
    id: "plan", title: "5. Plan and compare",
    body: (
      <p>
        Weft plans every class together and gives you several complete options. Each shows its free hours, when the last
        lesson ends, and any lesson that did not fit, with the reason. Compare two side by side before you decide.
      </p>
    ),
  },
  {
    id: "publish", title: "6. Publish",
    body: (
      <>
        <p>One button publishes all classes together. From then on:</p>
        <ul>
          <li>Teachers sign in and see their own week. Make their accounts on <strong>Accounts</strong>.</li>
          <li>Students make their own account with the link from <strong>Accounts</strong> and choose their class.</li>
          <li>Anyone can take the week along as a PDF, a calendar file or a spreadsheet.</li>
        </ul>
      </>
    ),
  },
  {
    id: "changes", title: "7. When something changes",
    body: (
      <p>
        Open the timetable and pick the lesson. Give it to another teacher, move it or change its room, for one day, for
        some weeks or for good. Weft checks every change against all other timetables, and tells the people it concerns.
      </p>
    ),
  },
];

export default function GuidePage() {
  return <Reading path="/guide" narrow="From a list" wide="to a week" lead="Seven steps from an empty college to a published timetable." sections={SECTIONS} />;
}
