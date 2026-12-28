"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, setToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { LoginResponse, MyTimetableResponse } from "@/lib/types";
import { DeleteDialog } from "@/features/college/DeleteDialog";
import { ChooseClass } from "@/features/timetable/ChooseClass";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export default function AccountPage() {
  const { me } = useAuth();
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
      <PageHeader title="Your account">{me?.name}, {me?.email}</PageHeader>
      {me?.role === "student" && <MyClass />}
      <h2 className="text-xl font-semibold">Change password</h2>
      <p className="mb-4 text-ink-soft">You stay signed in here. Every other device is signed out.</p>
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
      <section className="mt-12 max-w-2xl border-t pt-8">
        <h2 className="text-xl font-semibold">Delete account</h2>
        <p className="mb-4 text-ink-soft">
          Your name, email and password are removed. Timetables stay with the college.
          {me?.role === "admin" && " The last administrator cannot leave; delete the college in the settings instead."}
        </p>
        <DeleteDialog title="Delete your account?" button="Delete account" gone="Your account was deleted" onDelete={(password) => apiDelete("/auth/me", { password })}>
          You are signed out and cannot sign in again. It cannot be undone.
        </DeleteDialog>
      </section>
    </>
  );
}

function MyClass() {
  const { data } = useQuery({ queryKey: ["my", "week", "student"], queryFn: () => apiGet<MyTimetableResponse>("/api/v1/my/timetable") });
  if (!data) return <Skeleton className="mb-12 h-40" />;
  return <div className="mb-12"><ChooseClass current={data.group?.id} onDone={(g) => toast.success(`Your class is ${g.name}`)} /></div>;
}
