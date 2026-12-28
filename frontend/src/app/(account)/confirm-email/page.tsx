"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AccountTitle } from "@/components/AccountForm";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Opened from the email, with the token behind the #. */
export default function ConfirmEmailPage() {
  const { retry } = useAuth();
  const asked = useRef(false);
  const confirm = useMutation({
    mutationFn: () => apiPost<{ email: string }>("/auth/confirm-email", { token: window.location.hash.slice(1) }),
    onSuccess: retry,
  });
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    confirm.mutate();
  }, [confirm]);

  if (confirm.error) return <><AccountTitle title="This link does not work">{confirm.error.message}</AccountTitle><Button asChild size="lg"><Link href="/login">Continue</Link></Button></>;
  if (!confirm.data) return <Skeleton className="h-40" />;
  return (
    <>
      <AccountTitle title="Email confirmed">{confirm.data.email} belongs to you. Thank you.</AccountTitle>
      <Button asChild size="lg"><Link href="/login">Continue</Link></Button>
    </>
  );
}
