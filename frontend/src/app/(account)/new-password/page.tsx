"use client";

import { useRouter } from "next/navigation";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import type { LoginResponse } from "@/lib/types";
import { AccountForm, AccountTitle, NEW_PASSWORD } from "@/components/AccountForm";

/** Opened from the email. The token is behind the #, so it never reaches a server log. */
export default function NewPasswordPage() {
  const router = useRouter();
  const { login } = useAuth();
  return (
    <>
      <AccountTitle title="Choose a new password">You are signed out on every other device.</AccountTitle>
      <AccountForm
        fields={[{ ...NEW_PASSWORD, label: "New password" }]}
        button="Save and sign in"
        busy="Saving"
        submit={async ({ password }) => {
          const { access_token } = await apiPost<LoginResponse>("/auth/new-password", { token: window.location.hash.slice(1), password });
          router.replace(homeFor((await login(access_token)).role));
        }}
      />
    </>
  );
}
