import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { DoorCheckInView } from "@/components/door-check-in-view";
import { passOptionsForEvent } from "@/lib/issue-pass";
import { isAssistantRole } from "@/lib/permissions";
import { fetchAllTicketTypes } from "@/lib/ticket-types";
import { fetchWalkInSales } from "@/lib/walk-in-sale";

export default async function AssistantCheckInPage({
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

  if (!isAssistantRole(profile?.role)) redirect("/");

  const { data: competition } = await supabase
    .from("competitions")
    .select("*")
    .eq("id", id)
    .single();

  if (!competition) notFound();

  const ticketTypes = await fetchAllTicketTypes(supabase, id);
  const recentSales = await fetchWalkInSales(supabase, id);

  return (
    <DoorCheckInView
      backHref="/assistant"
      backLabel="Back to reception"
      competitionId={competition.id}
      eventName={competition.name}
      passOptions={passOptionsForEvent(competition, ticketTypes)}
      recentSales={recentSales}
      canOperate
    />
  );
}
