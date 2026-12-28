"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import type { AdminResponse, College } from "@/lib/types";
import { Confirm } from "@/components/Confirm";
import { PageHeader } from "@/components/PageHeader";
import { CopyCode } from "@/components/site/CopyCode";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const ROLES = Object.keys(ROLE_LABELS) as Role[];

function RoleSelect({ value, onChange, ...props }: { value: string; onChange: (r: string) => void; disabled?: boolean; id?: string; "aria-label"?: string }) {
  return (
    <Select value={value} onValueChange={onChange} disabled={props.disabled}>
      <SelectTrigger id={props.id} aria-label={props["aria-label"]}><SelectValue /></SelectTrigger>
      <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export default function AccountsPage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["users"], queryFn: () => apiGet<AdminResponse[]>("/auth/users") });
  const [adding, setAdding] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["users"] });
  const change = useMutation({
    mutationFn: ({ id, ...body }: { id: number; role?: string; is_active?: boolean }) => apiPatch(`/auth/users/${id}`, body),
    onSuccess: () => toast.success("Saved"),
    onError: (e) => toast.error(e.message),
    onSettled: refresh,
  });

  return (
    <>
      <PageHeader title="Accounts" actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add account</Button>}>
        Who can sign in, and what they can do.
      </PageHeader>
      <StudentLink />
      {error ? <ErrorBanner message={error.message} onRetry={refetch} /> : !data ? <Skeleton className="h-64" /> : (
        <div className="panel relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr>{["Name", "Email", "Role", "Can sign in"].map((h) => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="px-5 py-3 font-semibold">{u.name}{u.id === me?.id && <span className="font-normal text-ink-soft"> (you)</span>}</td>
                  <td className="px-5 py-3">{u.email}</td>
                  <td className="w-56 px-5 py-3">
                    <RoleSelect aria-label={`Role of ${u.name}`} value={u.role} disabled={u.id === me?.id} onChange={(role) => change.mutate({ id: u.id, role })} />
                  </td>
                  <td className="px-5 py-3">
                    <Switch aria-label={`${u.name} can sign in`} checked={u.is_active} disabled={u.id === me?.id} onCheckedChange={(is_active) => change.mutate({ id: u.id, is_active })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={adding} onOpenChange={setAdding}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="mb-6">
            <SheetTitle>Add account</SheetTitle>
            <SheetDescription>Give them the password yourself. They can change it after signing in.</SheetDescription>
          </SheetHeader>
          <AddAccount onDone={() => { setAdding(false); refresh(); }} />
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Students make their own account with this link, so nobody types in a whole year. */
function StudentLink() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["college"], queryFn: () => apiGet<College>("/api/v1/college/") });
  const replace = useMutation({
    mutationFn: () => apiPost<College>("/api/v1/college/join-code"),
    onSuccess: (next) => { queryClient.setQueryData(["college"], next); toast.success("The old link no longer works"); },
    onError: (e) => toast.error(e.message),
  });
  if (!data) return <Skeleton className="mb-8 h-32" />;
  const link = `${window.location.origin}/join/${data.join_code}`;
  return (
    <section className="panel mb-8 p-5">
      <h2 className="text-lg font-semibold">Link for students</h2>
      <p className="text-ink-soft">Whoever has it can make a student account, choose a class and see its published timetable.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <CopyCode code={link} className="min-w-0 max-w-full" />
        <Confirm
          trigger={<Button variant="ghost" disabled={replace.isPending}>Replace link</Button>}
          title="Replace the link for students?"
          action="Replace link"
          onConfirm={() => replace.mutate()}
        >
          The old one stops working at once. Students who already have an account keep it.
        </Confirm>
      </div>
    </section>
  );
}

function AddAccount({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "teacher" });
  const add = useMutation({
    mutationFn: () => apiPost("/auth/users", form),
    onSuccess: () => { toast.success(`${form.name} can sign in now`); onDone(); },
  });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
      {([["name", "Name", "text"], ["email", "Email", "email"], ["password", "First password", "password"]] as const).map(([key, label, type]) => (
        <div key={key} className="space-y-1.5">
          <Label htmlFor={key}>{label}</Label>
          <Input id={key} type={type} required minLength={key === "password" ? 8 : undefined} autoComplete={key === "password" ? "new-password" : "off"} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        </div>
      ))}
      <div className="space-y-1.5">
        <Label htmlFor="role">Role</Label>
        <RoleSelect id="role" value={form.role} onChange={(role) => setForm({ ...form, role })} />
      </div>
      {add.error && <ErrorBanner message={add.error.message} />}
      <Button type="submit" className="w-full" disabled={add.isPending}>{add.isPending ? "Adding" : "Add account"}</Button>
    </form>
  );
}
