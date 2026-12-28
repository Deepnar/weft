"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import type { LoginResponse } from "@/lib/types";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Accounts made by scripts/seed_demo.py. Only offered when the site is built as a demo. */
const DEMO = process.env.NEXT_PUBLIC_DEMO === "true" ? {
  password: "fernhill-demo",
  accounts: [
    { label: "Administrator", email: "admin@fernhill.example.edu" },
    { label: "Teacher", email: "mara.lindqvist@fernhill.example.edu" },
    { label: "Student", email: "student@fernhill.example.edu" },
  ],
} : null;

export default function LoginPage() {
  const router = useRouter();
  const { login, me, status } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const signIn = useMutation({
    mutationFn: async (who: { email: string; password: string }) => {
      const { access_token } = await apiPost<LoginResponse>("/auth/login", who);
      return login(access_token);
    },
  });
  useEffect(() => {
    if (status === "signed-in" && me) router.replace(homeFor(me.role));
  }, [status, me, router]);
  const busy = signIn.isPending || signIn.isSuccess;

  return (
    <AuthFrame title="The whole college, on one timetable" intro="Every class planned together, with no clashes.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); signIn.mutate({ email, password }); }}>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {signIn.error && <ErrorBanner message={signIn.error.message === "Invalid credentials" ? "That email and password do not match." : signIn.error.message} />}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Signing in" : "Sign in"}</Button>
      </form>
      {DEMO ? (
        <div className="mt-8 border-t pt-6">
          <p className="mb-3">This is a demo with an invented college. Look around as:</p>
          <div className="flex flex-wrap gap-2">
            {DEMO.accounts.map((a) => (
              <Button key={a.email} variant="outline" disabled={busy} onClick={() => signIn.mutate({ email: a.email, password: DEMO.password })}>
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-6 text-ink-soft">New here? <Link href="/register" className="link">Create a student account</Link></p>
      )}
    </AuthFrame>
  );
}
