"use client";

import Link from "next/link";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { LoginResponse } from "@/lib/types";
import { useSiteOptions } from "@/hooks/use-resources";
import { AccountForm, AccountTitle, EMAIL, useGoHomeWhenSignedIn } from "@/components/AccountForm";

export default function LoginPage() {
  const { login } = useAuth();
  const { data: options } = useSiteOptions();
  useGoHomeWhenSignedIn();
  return (
    <>
      <AccountTitle title="Welcome back" />
      <AccountForm
        fields={[EMAIL, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]}
        button="Sign in"
        busy="Signing in"
        submit={async (who) => {
          const { access_token } = await apiPost<LoginResponse>("/auth/login", who).catch((e: Error) => {
            throw e.message === "Invalid credentials" ? new Error("That email and password do not match.") : e;
          });
          await login(access_token);
        }}
      />
      <p className="mt-6"><Link href="/forgot-password" className="link">Forgot your password?</Link></p>
      {options?.sign_up !== false && (
        <p className="mt-8 border-t pt-6 text-ink-soft">New here? <Link href="/sign-up" className="link">Create your college</Link></p>
      )}
      <p className="mt-2 text-ink-soft">Students join with the link from their college.</p>
    </>
  );
}
