import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { AdminReadOnlyBanner } from "@/components/admin-read-only-banner";
import { DoorCheckInView } from "@/components/door-check-in-view";
import { canPerformAdminWrites } from "@/lib/admin-access";
import { requireAdminPanelAccess } from "@/lib/admin-page-auth";
import { passOptionsForEvent } from "@/lib/issue-pass";
import { fetchAllTicketTypes } from "@/lib/ticket-types";
import { fetchWalkInSales } from "@/lib/walk-in-sale";

export default async function AdminCheckInPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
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
  const canOperate = canPerformAdminWrites(profile?.role);

  const { data: competition } = await supabase
    .from("competitions")
    .select("*")
    .eq("id", id)
    .single();

  if (!competition) notFound();

  const ticketTypes = await fetchAllTicketTypes(supabase, id);
  const recentSales = canOperate ? await fetchWalkInSales(supabase, id) : [];

  return (
    <>
      {canOperate ? null : (
        <div className="mx-auto max-w-2xl">
          <AdminReadOnlyBanner />
        </div>
      )}
      <DoorCheckInView
        backHref={`/admin/competitions/${id}`}
        backLabel="Back to event"
        competitionId={competition.id}
        eventName={competition.name}
        passOptions={passOptionsForEvent(competition, ticketTypes)}
        recentSales={recentSales}
        canOperate={canOperate}
        readOnlyMessage="Check-in scanning and door sales are disabled for view-only staff accounts."
      />
    </>
  );
}
