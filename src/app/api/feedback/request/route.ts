import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertCanRequestFeedback } from "@/lib/judge-feedback";
import { sendJudgeFeedbackRequestedEmail } from "@/lib/email/judge-feedback-requested";
import { getSiteUrl } from "@/lib/stripe";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      competitionId?: string;
      judgeId?: string;
    };
    const competitionId = body.competitionId?.trim();
    const judgeId = body.judgeId?.trim();

    if (!competitionId || !judgeId) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    if (judgeId === user.id) {
      return NextResponse.json(
        { error: "You cannot request feedback from yourself." },
        { status: 400 }
      );
    }

    const eligibility = await assertCanRequestFeedback(
      user.id,
      competitionId,
      judgeId
    );
    if ("error" in eligibility) {
      return NextResponse.json({ error: eligibility.error }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: inserted, error: insertError } = await admin
      .from("judge_feedback_requests")
      .insert({
        competition_id: competitionId,
        requester_id: user.id,
        registration_id: eligibility.registrationId,
        judge_id: judgeId,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "You have already requested feedback from this judge." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    const [judgeAuthResult, { data: judgeProfile }, { data: dancerProfile }, { data: competition }] =
      await Promise.all([
        admin.auth.admin.getUserById(judgeId),
        admin.from("profiles").select("full_name").eq("id", judgeId).maybeSingle(),
        admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
        admin.from("competitions").select("name").eq("id", competitionId).maybeSingle(),
      ]);

    const judgeEmail = judgeAuthResult.data?.user?.email;
    if (judgeEmail && inserted?.id) {
      const siteUrl = getSiteUrl(request);
      await sendJudgeFeedbackRequestedEmail({
        to: judgeEmail,
        judgeName: judgeProfile?.full_name ?? "Judge",
        dancerName: dancerProfile?.full_name ?? "A dancer",
        competitionName: competition?.name ?? "the competition",
        replyUrl: `${siteUrl}/judge/feedback/${inserted.id}`,
      });
    }

    return NextResponse.json({ ok: true, id: inserted?.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
