import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";
import { ISSUES } from "@/lib/site";

export const metadata: Metadata = { title: "Accessibility", description: "How Weft works with a keyboard, a screen reader and less motion." };

export default function AccessibilityPage() {
  return (
    <Reading
      path="/accessibility"
      narrow="A timetable is"
      wide="for everyone"
      lead="Weft aims at level AA of the Web Content Accessibility Guidelines 2.1."
      sections={[
        {
          id: "works", title: "What works",
          body: (
            <ul>
              <li>Every page can be used with a keyboard alone, and shows where you are.</li>
              <li>Timetables are real tables or lists with headings, which a screen reader can read out.</li>
              <li>Text can be enlarged to twice its size. Colour is never the only sign.</li>
              <li>If your device asks for less motion, nothing moves by itself.</li>
            </ul>
          ),
        },
        {
          id: "gaps", title: "What does not, yet",
          body: (
            <ul>
              <li>The PDF files have no tags for screen readers. Use the page or the calendar file instead.</li>
              <li>The pages were checked with an automatic tool and by keyboard, not yet by people who use a screen reader every day.</li>
            </ul>
          ),
        },
        { id: "tell", title: "Something is in your way", body: <p><a href={ISSUES} className="link">Say what it is</a>. It counts as a bug.</p> },
      ]}
    />
  );
}
