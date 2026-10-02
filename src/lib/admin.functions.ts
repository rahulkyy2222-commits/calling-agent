import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeCall, upsertCall, setSetting, vapiFetch } from "./vapi.server";

/* eslint-disable @typescript-eslint/no-explicit-any */

async function assertAdmin(context: { supabase: any; userId: string }) {
  const [{ data: isAdmin }, { data: isActive }] = await Promise.all([
    context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    context.supabase.rpc("is_active_user", { _user_id: context.userId }),
  ]);
  if (!isAdmin || !isActive) throw new Error("Permission denied");
}

// Simple in-memory throttle per isolate for sensitive actions
const lastHit = new Map<string, number>();
function throttle(key: string, ms: number) {
  const now = Date.now();
  if ((lastHit.get(key) ?? 0) > now - ms)
    throw new Error("Please wait a moment before trying again");
  lastHit.set(key, now);
}

/* ---------- First-run setup (public, only works when no admin exists) ---------- */

export const getSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  return { needsSetup: (count ?? 0) === 0 };
});

export const createFirstAdmin = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().email().max(255),
        password: z.string().min(8).max(72),
        fullName: z.string().trim().min(1).max(100),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("Setup has already been completed");
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ---------- Users ---------- */

const RoleEnum = z.enum(["admin", "viewer"]);

async function activeAdminCount(admin: any, excludeId?: string) {
  const { data: roles } = await admin.from("user_roles").select("user_id").eq("role", "admin");
  const ids = (roles ?? []).map((r: any) => r.user_id).filter((id: string) => id !== excludeId);
  if (!ids.length) return 0;
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .in("id", ids)
    .eq("is_active", true);
  return count ?? 0;
}

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().email().max(255),
        fullName: z.string().trim().min(1).max(100),
        role: RoleEnum,
        password: z.string().min(8).max(72),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    throttle(`create:${context.userId}`, 2000);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName, role: data.role },
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), role: RoleEnum }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.role === "viewer" && (await activeAdminCount(supabaseAdmin, data.userId)) === 0) {
      throw new Error("You can't remove the last active admin");
    }
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error("Could not update role");
    return { ok: true };
  });

export const setUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.active) {
      const { data: isAdmin } = await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", data.userId)
        .eq("role", "admin")
        .maybeSingle();
      if (isAdmin && (await activeAdminCount(supabaseAdmin, data.userId)) === 0) {
        throw new Error("You can't deactivate the last active admin");
      }
    }
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_active: data.active })
      .eq("id", data.userId);
    if (error) throw new Error("Could not update user");
    await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.active ? "none" : "876000h",
    });
    return { ok: true };
  });

/* ---------- Vapi ---------- */

export const getVapiSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("app_settings")
      .select("key, value")
      .in("key", ["last_sync_at", "last_webhook_at"]);
    const get = (k: string) => (rows ?? []).find((r) => r.key === k)?.value as string | null;
    return {
      hasPrivateKey: !!process.env["VAPI_PRIVATE_KEY"],
      hasServerSecret: !!process.env["VAPI_SERVER_SECRET"],
      assistantId: process.env["VAPI_ASSISTANT_ID"] ?? null,
      lastSyncAt: get("last_sync_at") ?? null,
      lastWebhookAt: get("last_webhook_at") ?? null,
    };
  });

export const testVapiConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    throttle(`test:${context.userId}`, 3000);
    const key = process.env["VAPI_PRIVATE_KEY"];
    if (!key) return { status: "not_configured" as const, message: "Vapi private key is not set" };
    try {
      const assistantId = process.env["VAPI_ASSISTANT_ID"];
      const res = await vapiFetch(
        assistantId ? `/assistant/${encodeURIComponent(assistantId)}` : "/assistant?limit=1",
        key,
      );
      if (res.ok) {
        const body: any = await res.json().catch(() => null);
        return {
          status: "connected" as const,
          message:
            assistantId && body?.name
              ? `Connected — assistant "${body.name}"`
              : "Connected to Vapi",
        };
      }
      if (res.status === 401 || res.status === 403)
        return { status: "error" as const, message: "Vapi rejected the API key" };
      if (res.status === 404)
        return { status: "error" as const, message: "Assistant ID not found in Vapi" };
      return { status: "error" as const, message: `Vapi responded with status ${res.status}` };
    } catch {
      return { status: "error" as const, message: "Could not reach Vapi" };
    }
  });

export const syncVapiCalls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    throttle(`sync:${context.userId}`, 10000);
    const key = process.env["VAPI_PRIVATE_KEY"];
    if (!key) throw new Error("Vapi is not configured. Add your Vapi private key first.");
    const assistantId = process.env["VAPI_ASSISTANT_ID"];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let synced = 0;
    let before: string | undefined;
    for (let page = 0; page < 10; page++) {
      const qs = new URLSearchParams({ limit: "100" });
      if (assistantId) qs.set("assistantId", assistantId);
      if (before) qs.set("createdAtLt", before);
      const res = await vapiFetch(`/call?${qs}`, key);
      if (res.status === 429) break;
      if (!res.ok) throw new Error(`Vapi request failed (status ${res.status})`);
      const calls: any[] = await res.json();
      if (!Array.isArray(calls) || calls.length === 0) break;
      for (const c of calls) {
        const row = normalizeCall(c);
        if (!row) continue;
        await upsertCall(supabaseAdmin, row, c.status === "ended");
        synced++;
      }
      if (calls.length < 100) break;
      before = calls[calls.length - 1]?.createdAt;
      if (!before) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    await setSetting(supabaseAdmin, "last_sync_at", new Date().toISOString());
    return { synced };
  });

/* ---------- Types ---------- */

export type UserRow = {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  user_roles: {
    role: "admin" | "viewer";
  };
};
