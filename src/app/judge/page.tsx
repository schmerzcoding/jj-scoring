import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { formatEventDateRange } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import {
  fetchJudgeFeedbackScore,
  fetchJudgeIncomingRequests,
} from "@/lib/judge-feedback";

export default async function JudgeDashboard() {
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

  if (profile?.role !== "judge" && profile?.role !== "admin") redirect("/");

  const [{ data: assignments }, incoming, feedbackScore] = await Promise.all([
    supabase
      .from("competition_judges")
      .select("*, competition:competitions(*)")
      .eq("judge_id", user.id),
    fetchJudgeIncomingRequests(user.id, supabase),
    fetchJudgeFeedbackScore(user.id, supabase),
  ]);

  const pendingRequests = incoming.filter((row) => row.status === "pending");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Judge Panel</h1>
        <p className="mt-1 text-muted">
          Score participants in your assigned competitions.
        </p>
        {feedbackScore && (
          <p className="mt-3 text-sm text-muted">
            Your private feedback score:{" "}
            <span className="font-medium text-foreground">
              {feedbackScore.average.toFixed(1)} / 5
            </span>{" "}
            ({feedbackScore.ratingCount} rating
            {feedbackScore.ratingCount === 1 ? "" : "s"}) — only you can see this.
          </p>
        )}
      </div>

      {incoming.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Feedback requests</h2>
          <div className="grid gap-3">
            {incoming.map((row) => (
              <Link
                key={row.id}
                href={`/judge/feedback/${row.id}`}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-overlay p-5 transition-colors hover:border-brand-800/40"
              >
                <div>
                  <p className="font-medium text-foreground">{row.dancerName}</p>
                  <p className="mt-1 text-sm text-muted">
                    {row.competitionName} · {row.dancerRole}
                  </p>
                </div>
                <span className="text-xs capitalize text-muted">{row.status}</span>
              </Link>
            ))}
          </div>
          {pendingRequests.length > 0 && (
            <p className="text-xs text-muted">
              Feedback is optional. You can reply, skip, or leave a request waiting.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4">
        {assignments?.length === 0 && (
          <EmptyState
            icon="gavel"
            title="No assignments yet"
            description="When an organizer assigns you to a competition, it will appear here."
          />
        )}
        <div className="stagger-children grid gap-4">
          {assignments?.map((assignment) => {
            const comp = assignment.competition;
            if (!comp) return null;
            return (
              <Link
                key={assignment.id}
                href={`/judge/${comp.id}`}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20 transition-all hover:border-brand-800/40 hover:shadow-brand-950/10"
              >
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {comp.name}
                  </h2>
                  <div className="mt-1 flex gap-4 text-sm text-muted">
                    {comp.location && <span>{comp.location}</span>}
                    <span>
                      {formatEventDateRange(comp.event_date, comp.event_end_date)}
                    </span>
                  </div>
                </div>
                <StatusBadge status={comp.status} />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
