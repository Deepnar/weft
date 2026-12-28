import type { Metadata } from "next";
import Link from "next/link";
import { ContactLink, Operator } from "@/components/site/Operator";
import { Reading } from "@/components/site/Reading";
import { ISSUES, PRIVATE_REPORT } from "@/lib/site";

export const metadata: Metadata = { title: "Contact", description: "Where to ask a question about Weft, report a problem or tell us about a security hole." };

export default function ContactPage() {
  return (
    <Reading
      path="/contact"
      narrow="Say it"
      wide="straight"
      lead="There is no support team. A real person reads what you write, and may need a few days."
      sections={[
        { id: "broken", title: "Something is broken, or missing", body: <p><a href={ISSUES} className="link">Open an issue on GitHub</a>. It is public, so leave out names and passwords.</p> },
        { id: "account", title: "Your account or your data", body: <p>First ask an administrator of your college: they can change your account. To reach <Operator />, <ContactLink />.</p> },
        { id: "security", title: "You found a security hole", body: <p>Please <a href={PRIVATE_REPORT} className="link">report it privately</a>, not in an issue. The <Link href="/security" className="link">security page</Link> says what helps.</p> },
      ]}
    />
  );
}
