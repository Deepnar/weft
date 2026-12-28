"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiPost, setToken } from "@/lib/api";
import type { LoginResponse } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AccountPage() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const change = useMutation({
    mutationFn: () => apiPost<LoginResponse>("/auth/password", { current_password: current, new_password: next }),
    onSuccess: ({ access_token }) => {
      setToken(access_token);
      setCurrent("");
      setNext("");
      toast.success("Password changed");
    },
  });
  return (
    <>
      <PageHeader title="Change password">You stay signed in here. Every other device is signed out.</PageHeader>
      <form className="max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); change.mutate(); }}>
        <div className="space-y-1.5">
          <Label htmlFor="current">Current password</Label>
          <Input id="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="next">New password</Label>
          <Input id="next" type="password" autoComplete="new-password" required minLength={8} aria-describedby="next-help" value={next} onChange={(e) => setNext(e.target.value)} />
          <p id="next-help" className="text-sm text-ink-soft">At least 8 characters.</p>
        </div>
        {change.error && <ErrorBanner message={change.error.message} />}
        <Button type="submit" disabled={change.isPending}>{change.isPending ? "Changing" : "Change password"}</Button>
      </form>
    </>
  );
}
