import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";
import { LimitsTable } from "./LimitsTable";

export const metadata: Metadata = { title: "Limits", description: "What one college can use here, and what Weft cannot do." };

export default function LimitsPage() {
  return (
    <Reading
      path="/limits"
      narrow="How far"
      wide="it stretches"
      lead="The computers behind this site are shared, so every college gets the same share. Your own copy has no limits."
      sections={[
        { id: "here", title: "On this site", body: <LimitsTable /> },
        {
          id: "not", title: "What Weft does not do",
          body: (
            <ul>
              <li>Students choosing their own courses. Classes are planned as a whole.</li>
              <li>One subject shared by two teachers in the same hour. Labs in batches work.</li>
              <li>A break that is at another hour on another day.</li>
              <li>Buses, meals, fees or attendance.</li>
            </ul>
          ),
        },
      ]}
    />
  );
}
