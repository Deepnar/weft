"use client";

import { useMutation } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

/** Shown until the link in the email was opened. Only where the site can send email. */
export function ConfirmEmail() {
  const { me } = useAuth();
  const send = useMutation({ mutationFn: () => apiPost("/auth/send-confirmation") });
  if (!me || me.email_confirmed) return null;
  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-warning/40 bg-surface px-5 py-3 print:hidden" role="status">
      <p className="flex-1">
        {send.isSuccess ? `Sent to ${me.email}.` : send.error ? send.error.message : `Open the link we sent to ${me.email}, so a forgotten password can reach you.`}
      </p>
      {!send.isSuccess && <Button variant="outline" size="sm" disabled={send.isPending} onClick={() => send.mutate()}>Send it again</Button>}
    </div>
  );
}
