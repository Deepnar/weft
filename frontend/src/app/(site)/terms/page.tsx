import type { Metadata } from "next";
import Link from "next/link";
import { ContactLink, Operator } from "@/components/site/Operator";
import { Reading } from "@/components/site/Reading";
import { REPO } from "@/lib/site";

export const metadata: Metadata = { title: "Terms", description: "What you can expect of this site, and what it expects of you." };

export default function TermsPage() {
  return (
    <Reading
      path="/terms"
      narrow="The fine print,"
      wide="in large"
      changed="28 December 2026"
      lead={<>These are the terms between you and <Operator />. By creating an account you accept them.</>}
      sections={[
        { id: "service", title: "What you get", body: <p>A place to plan, publish and look up the timetables of a college. It is free. There is no promise that it is always reachable, and it may one day end. If it does, administrators are told beforehand where possible, so they can download their data.</p> },
        {
          id: "you", title: "What you agree to",
          body: (
            <ul>
              <li>Enter data about people only if your college is allowed to.</li>
              <li>Keep your password to yourself, and tell an administrator if someone else has it.</li>
              <li>Do not break in, overload the site, get around its limits or put unlawful things on it.</li>
              <li>Create a college only for an institution you may act for, or for trying Weft out.</li>
            </ul>
          ),
        },
        { id: "yours", title: "What stays yours", body: <p>Everything you enter, and every timetable made from it. You only allow the site to store and process it in order to work. You can <strong>download</strong> or <strong>delete</strong> it at any time in the settings.</p> },
        { id: "check", title: "Check before you publish", body: <p>A plan follows the lists and rules you entered. Whether it suits your college, and the laws it works under, is for you to check.</p> },
        { id: "end", title: "When we may step in", body: <p>An account or college that breaks these terms or endangers others can be blocked or deleted. Unless it is urgent, you hear about it first. The <Link href="/limits" className="link">limits</Link> can change if the site needs it.</p> },
        { id: "liability", title: "Liability", body: <p>The site is provided as it is, free of charge and without a guarantee. As far as the law allows, <Operator /> is not liable for damage from using it or from not being able to use it. Rights that the law gives you and that cannot be given up stay as they are.</p> },
        { id: "code", title: "The code", body: <p>The software has its own terms, the <a href={`${REPO}/blob/main/LICENSE`} className="link">MIT licence</a>. If you run your own copy, only those apply.</p> },
        { id: "changes", title: "Changes and questions", body: <p>If these terms change, so does the date at the top. If you do not agree with the new ones, you can delete your account. If you have questions, <ContactLink />.</p> },
      ]}
    />
  );
}
