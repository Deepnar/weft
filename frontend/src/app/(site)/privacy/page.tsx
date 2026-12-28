import type { Metadata } from "next";
import Link from "next/link";
import { ContactLink, Operator } from "@/components/site/Operator";
import { Reading } from "@/components/site/Reading";
import { HOSTS, MAILER } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy", description: "What is stored, who can see it and how to have it deleted." };

export default function PrivacyPage() {
  return (
    <Reading
      path="/privacy"
      narrow="What we keep,"
      wide="and why"
      changed="28 December 2026"
      lead="Weft keeps what a timetable needs and nothing about how you behave. No trackers on the site, no advertising, nothing sold."
      sections={[
        {
          id: "stored", title: "What is stored",
          body: (
            <ul>
              <li><strong>Your account:</strong> name, email, role, your class if you are a student, and a one-way hash of your password. Nobody can read the password itself.</li>
              <li><strong>What the college enters:</strong> names, emails, departments, working hours and availability of teachers, and its rooms, classes, subjects and timetables.</li>
              <li><strong>A record of changes:</strong> which account changed what, and when, so that a college can see who did something.</li>
              <li><strong>Your network address,</strong> in memory for at most a day, to stop people from guessing passwords.</li>
            </ul>
          ),
        },
        {
          id: "why", title: "Why",
          body: (
            <p>
              To plan and show timetables, to sign you in and to keep the site safe. A college decides what to enter about its
              teachers and students and answers for it. <Operator start /> stores it on the college&rsquo;s behalf.
            </p>
          ),
        },
        {
          id: "who", title: "Who can see it",
          body: (
            <>
              <p>The administrators and heads of department of your own college. Teachers and students see published timetables that concern them. Other colleges see nothing.</p>
              <p>
                {HOSTS
                  ? <>The site runs on the computers of {HOSTS}. They store the data for us, and keep short technical logs of visits.</>
                  : <>The data is on the computers of <Operator />, or of the hosting company they chose. Such companies keep short technical logs of visits.</>}
              </p>
              {MAILER && (
                <p>
                  The few emails we send, such as for a forgotten password, are carried by {MAILER}. It sees your address and
                  the message, and notes whether the message was opened and its links used. We do not use those notes.
                </p>
              )}
              <p>Nobody else gets it, unless a law demands it.</p>
            </>
          ),
        },
        {
          id: "long", title: "How long",
          body: (
            <ul>
              <li>An account until you delete it, on the page <strong>Your account</strong>.</li>
              <li>A college until an administrator deletes it, in the settings. Everything in it is deleted at once.</li>
              <li>Backups of the database, where there are any, are overwritten within 30 days.</li>
            </ul>
          ),
        },
        {
          id: "rights", title: "What you can ask for",
          body: (
            <p>
              You may see, correct, take along and delete what is stored about you. Most of it you can do yourself after signing
              in. For the rest, ask an administrator of your college, or <ContactLink />. If the answer does not
              satisfy you, you can complain to the data protection authority of your country.
            </p>
          ),
        },
        { id: "young", title: "Students under 18", body: <p>A college that gives its link to students who are not adults must have the permission its country asks for.</p> },
        { id: "browser", title: "In your browser", body: <p>There are no cookies. The <Link href="/cookies" className="link">cookies page</Link> names the one thing that is kept.</p> },
        { id: "changes", title: "When this changes", body: <p>The date at the top changes too. If it matters for data already stored, administrators are told before.</p> },
      ]}
    />
  );
}
