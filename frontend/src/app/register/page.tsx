"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { AuthFrame } from "@/components/AuthFrame";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const create = useMutation({
    mutationFn: () => apiPost("/auth/register", form),
    onSuccess: () => {
      toast.success("Account created. Sign in to continue.");
      router.replace("/login");
    },
  });
  return (
    <AuthFrame title="Create a student account" intro="Teachers and staff get their account from the college office.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        {([["name", "Name", "text", "name"], ["email", "Email", "email", "username"], ["password", "Password", "password", "new-password"]] as const).map(
          ([key, label, type, autoComplete]) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key}
                type={type}
                required
                autoComplete={autoComplete}
                minLength={key === "password" ? 8 : undefined}
                aria-describedby={key === "password" ? "password-help" : undefined}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
              {key === "password" && <p id="password-help" className="text-sm text-ink-soft">At least 8 characters.</p>}
            </div>
          ),
        )}
        {create.error && <ErrorBanner message={create.error.message} />}
        <Button type="submit" size="lg" className="w-full" disabled={create.isPending}>{create.isPending ? "Creating" : "Create account"}</Button>
      </form>
      <p className="mt-6 text-ink-soft">Have an account? <Link href="/login" className="link">Sign in</Link></p>
    </AuthFrame>
  );
}
