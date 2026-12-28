import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";
import { PRIVATE_REPORT, REPO } from "@/lib/site";

export const metadata: Metadata = { title: "Security", description: "How a college's data is protected, and how to report a problem." };

export default function SecurityPage() {
  return (
    <Reading
      path="/security"
      narrow="Tight"
      wide="weave"
      lead="What protects your college, in words you can check against the code."
      sections={[
        {
          id: "how", title: "How your data is protected",
          body: (
            <ul>
              <li><strong>Colleges are kept apart</strong> below every page and address, in one place in the code. A forgotten check fails instead of showing data.</li>
              <li><strong>Passwords</strong> are stored only as bcrypt hashes. After a few wrong guesses an account has to wait.</li>
              <li><strong>Roles</strong> are checked by the server for every request, never by the page alone.</li>
              <li><strong>Changing your password</strong> signs out every other device.</li>
              <li><strong>Only this site&rsquo;s own scripts</strong> may run in your browser, and they may only talk to its own server.</li>
              <li><strong>Every change</strong> is recorded with the account that made it.</li>
            </ul>
          ),
        },
        {
          id: "tested", title: "How it is tested",
          body: (
            <p>
              Every change runs through automatic tests, among them one that signs in as another college and tries every
              address. The packages it uses are watched for known holes.{" "}
              <a href={`${REPO}/actions`} className="link">The results are public</a>. No outside company has audited it.
            </p>
          ),
        },
        {
          id: "report", title: "You found a hole",
          body: (
            <p>
              Please <a href={PRIVATE_REPORT} className="link">report it privately</a>. Say what is affected and how to repeat it. Test
              only with your own college, and leave other people&rsquo;s data alone. Nobody who follows this has to fear trouble.
            </p>
          ),
        },
      ]}
    />
  );
}
