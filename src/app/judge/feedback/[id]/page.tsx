import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { JudgeFeedbackReplyForm } from "@/components/judge-feedback-reply-form";

export default async function JudgeFeedbackReplyPage({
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

  if (profile?.role !== "judge" && profile?.role !== "admin") redirect("/");

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    notFound();
  }

  const { data: row } = await admin
    .from("judge_feedback_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!row || row.judge_id !== user.id) notFound();

  const [{ data: competition }, { data: dancer }, { data: registration }] =
    await Promise.all([
      admin.from("competitions").select("name").eq("id", row.competition_id).maybeSingle(),
      admin.from("profiles").select("full_name").eq("id", row.requester_id).maybeSingle(),
      admin.from("registrations").select("role").eq("id", row.registration_id).maybeSingle(),
    ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/judge" className="text-sm text-brand-400 hover:text-brand-300 hover:underline">
        &larr; Back to judge panel
      </Link>

      <div>
        <h1 className="text-3xl font-bold text-foreground">Feedback request</h1>
        <p className="mt-2 text-muted">
          {dancer?.full_name ?? "A dancer"}
          {registration?.role ? ` (${registration.role})` : ""} asked for optional notes
          after {competition?.name ?? "the competition"}.
        </p>
      </div>

      {row.status === "pending" ? (
        <JudgeFeedbackReplyForm requestId={row.id} />
      ) : (
        <div className="rounded-2xl border border-border bg-surface-overlay p-6">
          <p className="text-sm font-medium text-foreground">
            {row.status === "completed" ? "You already sent this feedback." : "You skipped this request."}
          </p>
          {row.feedback_text && (
            <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{row.feedback_text}</p>
          )}
        </div>
      )}
    </div>
  );
}
