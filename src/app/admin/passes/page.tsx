import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AdminReadOnlyBanner } from "@/components/admin-read-only-banner";
import { canPerformAdminWrites } from "@/lib/admin-access";
import type { AdminUserRow } from "@/lib/admin-users";
import { requireAdminPanelAccess } from "@/lib/admin-page-auth";
import { passOptionsForEvent } from "@/lib/issue-pass";
import { IssuePassForm } from "./issue-pass-form";

export default async function AdminIssuePassesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  requireAdminPanelAccess(profile?.role);
  const readOnly = !canPerformAdminWrites(profile?.role);

  const [{ data: events }, { data: ticketTypes }, { data: users, error: usersError }] =
    await Promise.all([
      supabase.from("competitions").select("*").order("event_date", { ascending: false }),
      supabase.from("ticket_types").select("*").order("sort_order"),
      supabase.rpc("admin_list_users"),
    ]);

  const ticketTypesByEvent = new Map<string, NonNullable<typeof ticketTypes>>();
  for (const type of ticketTypes ?? []) {
    const current = ticketTypesByEvent.get(type.competition_id) ?? [];
    current.push(type);
    ticketTypesByEvent.set(type.competition_id, current);
  }

  const eventOptions = (events ?? []).map((event) => ({
    id: event.id,
    name: event.name,
    eventType: event.event_type,
    passOptions: passOptionsForEvent(event, ticketTypesByEvent.get(event.id) ?? []),
  }));

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/admin"
          className="text-sm text-brand-400 hover:text-brand-300 hover:underline"
        >
          &larr; Back to dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-foreground">Issue passes</h1>
        <p className="mt-1 text-muted">
          Generate Full, Social, J&J, or workshop passes for registered users who
          paid you directly.
        </p>
      </div>

      {readOnly && <AdminReadOnlyBanner />}

      {usersError ? (
        <div className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          Could not load users: {usersError.message}
        </div>
      ) : (
        <IssuePassForm
          events={eventOptions}
          users={(users ?? []) as AdminUserRow[]}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}
