"use client";

import { useState } from "react";
import Link from "next/link";
import { apiPost } from "@/lib/api";
import { useSiteOptions } from "@/hooks/use-resources";
import { AccountForm, AccountTitle, EMAIL } from "@/components/AccountForm";
import { Skeleton } from "@/components/ui/skeleton";

export default function ForgotPasswordPage() {
  const { data: options, isLoading } = useSiteOptions();
  const [sent, setSent] = useState<string | null>(null);
  const back = <p className="mt-6"><Link href="/login" className="link">Back to signing in</Link></p>;

  if (isLoading) return <Skeleton className="h-64" />;
  if (sent) {
    return (
      <>
        <AccountTitle title="Look in your inbox">
          If {sent} has an account, a link for a new password is on its way. It works for 30 minutes.
        </AccountTitle>
        {back}
      </>
    );
  }
  if (options && !options.email) {
    return (
      <>
        <AccountTitle title="Ask your administrator">
          This site does not send email. An administrator of your college can give you a new password on the Accounts page.
        </AccountTitle>
        <p className="text-ink-soft">Are you the only administrator? <Link href="/contact" className="link">Contact whoever runs this site</Link></p>
        {back}
      </>
    );
  }
  return (
    <>
      <AccountTitle title="Choose a new password">We send you a link for it.</AccountTitle>
      <AccountForm
        fields={[EMAIL]}
        button="Send the link"
        busy="Sending"
        submit={async ({ email }) => { await apiPost("/auth/forgot-password", { email }); setSent(email); }}
      />
      {back}
    </>
  );
}
