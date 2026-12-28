import type { Metadata } from "next";
import { Reading } from "@/components/site/Reading";

export const metadata: Metadata = { title: "Cookies", description: "Weft sets no cookies. What your browser keeps instead, and why." };

export default function CookiesPage() {
  return (
    <Reading
      path="/cookies"
      narrow="Cookies?"
      wide="None"
      changed="28 December 2026"
      lead="That is why no banner asked you about them."
      sections={[
        {
          id: "kept", title: "What your browser does keep",
          body: (
            <>
              <p>One entry in its local storage, and only after you sign in:</p>
              <table className="w-full text-left text-base">
                <thead><tr className="text-ink"><th className="py-2 pr-4 font-semibold">Name</th><th className="py-2 pr-4 font-semibold">For</th><th className="py-2 font-semibold">Gone</th></tr></thead>
                <tbody><tr className="border-t align-top"><td className="py-3 pr-4">timetable_token</td><td className="py-3 pr-4">Shows the server that you are signed in</td><td className="py-3">When you sign out, or after 12 hours</td></tr></tbody>
              </table>
              <p>The site cannot work without it, so it needs no permission. It is never used to follow you.</p>
            </>
          ),
        },
        { id: "others", title: "From others", body: <p>Nothing. Fonts, pictures and scripts all come from this site, so no other company learns that you were here.</p> },
      ]}
    />
  );
}
