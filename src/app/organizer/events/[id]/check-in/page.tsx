import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { DoorCheckInView } from "@/components/door-check-in-view";
import { isOrganizerRole } from "@/lib/permissions";
import { passOptionsForEvent } from "@/lib/issue-pass";
import { fetchAllTicketTypes } from "@/lib/ticket-types";
import { fetchWalkInSales } from "@/lib/walk-in-sale";

export default async function OrganizerCheckInPage({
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

  if (!profile || (!isOrganizerRole(profile.role) && profile.role !== "admin")) {
    redirect("/");
  }

  const { data: competition } = await supabase
    .from("competitions")
    .select("*")
    .eq("id", id)
    .single();

  if (!competition) notFound();

  if (profile.role === "organizer" && competition.created_by !== user.id) {
    redirect("/organizer");
  }

  const ticketTypes = await fetchAllTicketTypes(supabase, id);
  const recentSales = await fetchWalkInSales(supabase, id);

  return (
    <DoorCheckInView
      backHref={`/organizer/events/${id}`}
      backLabel="Back to event"
      competitionId={competition.id}
      eventName={competition.name}
      passOptions={passOptionsForEvent(competition, ticketTypes)}
      recentSales={recentSales}
      canOperate
    />
  );
}
