import Link from "next/link";

export function Agreement() {
  return (
    <p className="text-sm text-ink-soft">
      By creating an account you accept the <Link href="/terms" className="link">terms</Link>. The{" "}
      <Link href="/privacy" className="link">privacy page</Link> says what is stored.
    </p>
  );
}
