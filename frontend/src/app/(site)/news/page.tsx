import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";
import { REPO } from "@/lib/site";

export const metadata: Metadata = { title: "What's new", description: "What changed in each version of Weft." };

export default function NewsPage() {
  return (
    <Reading
      path="/news"
      narrow="Fresh off"
      wide="the loom"
      lead={<>What changed, newest first. Every single change is on <a href={`${REPO}/commits/main`} className="link">GitHub</a>.</>}
      sections={[{
        id: "1-0-1", title: "1.0.1, December 2026",
        body: (
          <ul>
            <li><strong>Emails.</strong> A link for a forgotten password, a check that an email is yours, and word when your password changes.</li>
            <li><strong>Easier to find.</strong> Search engines and shared links show what each page is about.</li>
          </ul>
        ),
      }, {
        id: "1-0-0", title: "1.0.0, December 2026",
        body: (
          <>
            <p>The first version to use for real.</p>
            <ul>
              <li><strong>Your own college.</strong> Anyone can create one. Colleges cannot see each other.</li>
              <li><strong>Whole college at once.</strong> Every class is planned together, with several options to compare.</li>
              <li><strong>Reasons.</strong> A lesson that does not fit says what stood in its way.</li>
              <li><strong>Import.</strong> Rooms, teachers, classes, subjects and lessons from a spreadsheet.</li>
              <li><strong>Student link.</strong> Students join by themselves and choose their class.</li>
              <li><strong>Leave any time.</strong> Download everything, or delete it.</li>
            </ul>
          </>
        ),
      }]}
    />
  );
}
