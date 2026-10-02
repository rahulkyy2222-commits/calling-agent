import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AdminOnly } from "@/components/layout/AdminOnly";
import { ErrorState, PageHeader } from "@/components/StateBlocks";
import { Button } from "@/components/ui/button";
import { getVapiSettings, testVapiConnection } from "@/lib/admin.functions";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/settings")({
  component: () => (
    <AdminOnly>
      <SettingsPage />
    </AdminOnly>
  ),
  head: () => ({
    meta: [
      { title: "Settings — AI Call Assistant" },
      { name: "description", content: "Vapi integration status and configuration." },
      { property: "og:title", content: "Settings — AI Call Assistant" },
      { property: "og:description", content: "Vapi integration status and configuration." },
    ],
  }),
});

function SettingsPage() {
  const getFn = useServerFn(getVapiSettings);
  const testFn = useServerFn(testVapiConnection);
  const s = useQuery({ queryKey: ["vapi-settings"], queryFn: () => getFn() });
  const test = useMutation({
    mutationFn: () => testFn(),
    onSuccess: (r) =>
      r.status === "connected" ? toast.success(r.message) : toast.error(r.message),
  });
  const status = test.data?.status ?? (s.data?.hasPrivateKey ? "untested" : "not_configured");
  const label = {
    connected: "Connected",
    not_configured: "Not configured",
    error: "Connection error",
    untested: "Configured (not tested)",
  }[status];
  const webhook =
    typeof window !== "undefined" ? `${window.location.origin}/api/public/vapi-webhook` : "";
  const rows: [string, string][] = [
    ["Connection status", label],
    ["Assistant ID", s.data?.assistantId ?? "Not set"],
    ["Webhook endpoint", webhook],
    ["Webhook secret", s.data?.hasServerSecret ? "Configured" : "Not set"],
    ["Last webhook received", formatDateTime(s.data?.lastWebhookAt)],
    ["Last sync", formatDateTime(s.data?.lastSyncAt)],
  ];
  return (
    <>
      <PageHeader
        title="Settings"
        description="Vapi integration"
        actions={
          <Button size="sm" onClick={() => test.mutate()} disabled={test.isPending}>
            Test connection
          </Button>
        }
      />
      <div className="rounded-xl border bg-card p-5 shadow-card">
        {s.isError ? (
          <ErrorState onRetry={() => s.refetch()} />
        ) : (
          <dl className="space-y-3 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 sm:flex-row sm:justify-between">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-all font-mono text-xs sm:text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </>
  );
}
