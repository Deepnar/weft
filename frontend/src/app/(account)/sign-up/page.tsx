"use client";

import { useState } from "react";
import Link from "next/link";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { LoginResponse } from "@/lib/types";
import { useSiteOptions } from "@/hooks/use-resources";
import { AccountForm, AccountTitle, EMAIL, NAME, NEW_PASSWORD, useGoHomeWhenSignedIn } from "@/components/AccountForm";
import { Agreement } from "@/components/Agreement";

const STARTS = [
  { sample: true, title: "With an example", text: "An invented college of 18 classes, ready to plan." },
  { sample: false, title: "Empty", text: "For your own teachers, rooms and classes." },
];

export default function SignUpPage() {
  const { login } = useAuth();
  const { data: options } = useSiteOptions();
  const [sample, setSample] = useState(true);
  useGoHomeWhenSignedIn();

  if (options?.sign_up === false) {
    return (
      <>
        <AccountTitle title="Sign-up is closed here">
          Whoever runs this site adds colleges themselves. You can also run Weft on your own computer.
        </AccountTitle>
        <p className="flex gap-6"><Link href="/install" className="link">Run it yourself</Link><Link href="/login" className="link">Sign in</Link></p>
      </>
    );
  }
  return (
    <>
      <AccountTitle title="Create your college">You become its administrator. It is free, and nobody else can see it.</AccountTitle>
      <AccountForm
        fields={[{ name: "college", label: "Name of the college", autoComplete: "organization" }, NAME, EMAIL, NEW_PASSWORD]}
        button="Create college"
        busy={sample ? "Setting up the example" : "Creating"}
        submit={async ({ college, name, email, password }) => {
          const { access_token } = await apiPost<LoginResponse>("/auth/sign-up", { college, name, email, password, sample });
          await login(access_token);
        }}
      >
        <fieldset>
          <legend className="mb-1.5 font-medium">Start</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {STARTS.map((s) => (
              <label key={s.title} className="cursor-pointer rounded-md border border-input p-4 hover:bg-canvas has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
                <input type="radio" name="start" className="sr-only" checked={sample === s.sample} onChange={() => setSample(s.sample)} />
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-ink-soft">{s.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Agreement />
      </AccountForm>
      <p className="mt-6 text-ink-soft">Have an account? <Link href="/login" className="link">Sign in</Link></p>
    </>
  );
}
