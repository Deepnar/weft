import { CONTACT_EMAIL, ISSUES, OPERATOR } from "@/lib/site";

/** Who answers for this copy of Weft, as far as they have said. */
export function Operator({ start = false }: { start?: boolean }) {
  return <>{OPERATOR ?? `${start ? "The" : "the"} person or college that runs this copy of Weft`}</>;
}

export function ContactLink() {
  return CONTACT_EMAIL
    ? <>write to <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a></>
    : <>write <a href={ISSUES} className="link">on GitHub</a></>;
}
