"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { LoginResponse } from "@/lib/types";
import { AccountForm, AccountTitle, EMAIL, NAME, NEW_PASSWORD, useGoHomeWhenSignedIn } from "@/components/AccountForm";
import { Agreement } from "@/components/Agreement";
import { Skeleton } from "@/components/ui/skeleton";

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const { login } = useAuth();
  const invitation = useQuery({ queryKey: ["join", code], retry: false, queryFn: () => apiGet<{ college: string }>(`/auth/join/${encodeURIComponent(code)}`) });
  useGoHomeWhenSignedIn();

  if (invitation.error) {
    return (
      <>
        <AccountTitle title="This link does not work">{invitation.error.message}</AccountTitle>
        <p>Ask your college for the current link. <Link href="/login" className="link">Sign in</Link></p>
      </>
    );
  }
  if (!invitation.data) return <Skeleton className="h-96" />;
  return (
    <>
      <AccountTitle title={`Join ${invitation.data.college}`}>For students. You choose your class next, and see its timetable.</AccountTitle>
      <AccountForm
        fields={[NAME, EMAIL, NEW_PASSWORD]}
        button="Create account"
        busy="Creating"
        submit={async (who) => {
          const { access_token } = await apiPost<LoginResponse>("/auth/join", { ...who, code });
          await login(access_token);
        }}
      >
        <Agreement />
      </AccountForm>
      <p className="mt-6 text-ink-soft">Have an account? <Link href="/login" className="link">Sign in</Link></p>
    </>
  );
}
