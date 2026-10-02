import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminOnly } from "@/components/layout/AdminOnly";
import { ErrorState, PageHeader } from "@/components/StateBlocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createUser, setUserActive, setUserRole } from "@/lib/admin.functions";
import { errorMessage, formatDateTime } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/users")({
  component: () => (
    <AdminOnly>
      <UsersPage />
    </AdminOnly>
  ),
  head: () => ({
    meta: [
      { title: "Users — AI Call Assistant" },
      { name: "description", content: "Manage dashboard users and roles." },
      { property: "og:title", content: "Users — AI Call Assistant" },
      { property: "og:description", content: "Manage dashboard users and roles." },
    ],
  }),
});

function UsersPage() {
  const qc = useQueryClient();
  const { profile: me } = useAuth();
  const users = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const [{ data: p, error }, { data: r }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at"),
        supabase.from("user_roles").select("user_id,role"),
      ]);
      if (error) throw error;
      return (p ?? []).map((u) => ({
        ...u,
        role: r?.some((x) => x.user_id === u.id && x.role === "admin") ? "admin" : "viewer",
      }));
    },
  });
  const roleFn = useServerFn(setUserRole);
  const activeFn = useServerFn(setUserActive);
  const done = {
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: unknown) => toast.error(errorMessage(e)),
  };
  const roleMut = useMutation({
    mutationFn: (d: { userId: string; role: "admin" | "viewer" }) => roleFn({ data: d }),
    ...done,
  });
  const activeMut = useMutation({
    mutationFn: (d: { userId: string; active: boolean }) => activeFn({ data: d }),
    ...done,
  });

  return (
    <>
      <PageHeader
        title="Users"
        description="Who can access this dashboard."
        actions={<AddUser />}
      />
      <div className="rounded-xl border bg-card shadow-card">
        {users.isError ? (
          <ErrorState onRetry={() => users.refetch()} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.data?.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.full_name}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>
                    <Select
                      value={u.role}
                      onValueChange={(v) =>
                        roleMut.mutate({ userId: u.id, role: v as "admin" | "viewer" })
                      }
                    >
                      <SelectTrigger className="h-8 w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>{u.is_active ? "Active" : "Inactive"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(u.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    {u.id !== me?.id && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (u.is_active && !confirm(`Deactivate ${u.email}?`)) return;
                          activeMut.mutate({ userId: u.id, active: !u.is_active });
                        }}
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  );
}

function AddUser() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "viewer" as "admin" | "viewer",
  });
  const fn = useServerFn(createUser);
  const mut = useMutation({
    mutationFn: () => fn({ data: f }),
    onSuccess: () => {
      toast.success("User created");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus className="size-4" /> Add user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input
              required
              value={f.fullName}
              onChange={(e) => setF({ ...f, fullName: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input
              required
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Temporary password</Label>
            <Input
              required
              minLength={8}
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select
              value={f.role}
              onValueChange={(v) => setF({ ...f, role: v as "admin" | "viewer" })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="viewer">Viewer</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="w-full" disabled={mut.isPending}>
            Create user
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
