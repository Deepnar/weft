"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** For what cannot be undone: asks for the password, and for a name to type when given one. */
export function DeleteDialog({ title, button, typeName, gone, onDelete, children }: {
  title: string;
  button: string;
  typeName?: string;
  /** Said once it has happened. */
  gone: string;
  onDelete: (password: string) => Promise<void>;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { logout } = useAuth();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  // Signing out while this page is still open would lead to the sign-in page.
  const deleted = useRef(false);
  useEffect(() => () => { if (deleted.current) logout(); }, [logout]);
  const remove = useMutation({
    mutationFn: () => onDelete(password),
    onSuccess: () => { deleted.current = true; toast.success(gone); router.replace("/"); },
  });
  return (
    <AlertDialog onOpenChange={() => { setName(""); setPassword(""); remove.reset(); }}>
      <AlertDialogTrigger asChild><Button variant="outline" className="border-destructive text-destructive hover:bg-destructive/5 hover:text-destructive">{button}</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); remove.mutate(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{children}</AlertDialogDescription>
          </AlertDialogHeader>
          {typeName && (
            <div className="space-y-1.5">
              <Label htmlFor="delete-name">Type {typeName}</Label>
              <Input id="delete-name" autoComplete="off" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="delete-password">Your password</Label>
            <Input id="delete-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {remove.error && <ErrorBanner message={remove.error.message} />}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={remove.isPending || (typeName != null && name.trim() !== typeName)}>
              {remove.isPending ? "Deleting" : button}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
