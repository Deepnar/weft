"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface AccountField {
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  hint?: string;
}

export const NAME: AccountField = { name: "name", label: "Your name", autoComplete: "name" };
export const EMAIL: AccountField = { name: "email", label: "Email", type: "email", autoComplete: "username" };
export const NEW_PASSWORD: AccountField = {
  name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 8 characters.",
};

/** Somebody with a session has no business on these pages. */
export function useGoHomeWhenSignedIn() {
  const router = useRouter();
  const { me, status } = useAuth();
  useEffect(() => {
    if (status === "signed-in" && me) router.replace(homeFor(me.role));
  }, [status, me, router]);
}

export function AccountTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="display text-4xl leading-tight">{title}</h1>
      {children && <p className="mt-3 text-lg text-ink-soft">{children}</p>}
    </div>
  );
}

/** The one form behind signing in, signing up, joining and passwords. */
export function AccountForm({ fields, button, busy, submit, children }: {
  fields: AccountField[];
  button: string;
  /** The button while the server works. */
  busy: string;
  submit: (values: Record<string, string>) => Promise<unknown>;
  children?: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const send = useMutation({ mutationFn: submit });
  const working = send.isPending || send.isSuccess;
  return (
    // The method only counts before the script has loaded: it keeps a password out of the address.
    <form
      method="post"
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
      }}
    >
      {fields.map((f) => {
        const secret = f.type === "password";
        return (
          <div key={f.name} className="space-y-1.5">
            <Label htmlFor={f.name} className="text-base">{f.label}</Label>
            <div className="relative">
              <Input
                id={f.name}
                name={f.name}
                type={secret && shown ? "text" : f.type ?? "text"}
                required
                autoComplete={f.autoComplete}
                minLength={f.autoComplete === "new-password" ? 8 : undefined}
                maxLength={secret ? 128 : 100}
                aria-describedby={f.hint && `${f.name}-hint`}
                className={secret ? "h-12 pr-20 text-base" : "h-12 text-base"}
              />
              {secret && (
                <button type="button" aria-pressed={shown} aria-label="Show password" onClick={() => setShown(!shown)} className="absolute inset-y-1 right-1 rounded-sm px-4 font-medium text-primary hover:bg-canvas">
                  {shown ? "Hide" : "Show"}
                </button>
              )}
            </div>
            {f.hint && <p id={`${f.name}-hint`} className="text-ink-soft">{f.hint}</p>}
          </div>
        );
      })}
      {children}
      {send.error && <ErrorBanner message={send.error.message} />}
      <Button type="submit" size="lg" className="w-full" disabled={working}>{working ? busy : button}</Button>
    </form>
  );
}
