import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { EventTypeBadge } from "@/components/event-type-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { isAssistantRole } from "@/lib/permissions";
import { formatEventDateRange } from "@/lib/utils";

export default async function AssistantDashboard() {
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

  const { data: events } = await supabase
    .from("competitions")
    .select("id, name, location, event_date, event_end_date, event_type, status")
    .order("event_date", { ascending: true, nullsFirst: false });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Reception</h1>
        <p className="mt-1 text-muted">
          Scan tickets at the door and record walk-in sales (cash or transfer).
        </p>
      </div>

      <div className="grid gap-4">
        {events?.length === 0 && (
          <EmptyState
            icon="calendar"
            title="No events"
            description="When an event is created, it will appear here for check-in."
          />
        )}
        {events?.map((event) => (
          <div
            key={event.id}
            className="flex flex-col gap-4 rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-foreground">{event.name}</h3>
                <EventTypeBadge type={event.event_type ?? "competition"} />
                <StatusBadge status={event.status} />
              </div>
              <div className="mt-1 flex flex-wrap gap-4 text-sm text-muted">
                {event.location && <span>{event.location}</span>}
                <span>
                  {formatEventDateRange(event.event_date, event.event_end_date)}
                </span>
              </div>
            </div>
            <Link href={`/assistant/events/${event.id}/check-in`}>
              <Button size="sm">Door check-in</Button>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
