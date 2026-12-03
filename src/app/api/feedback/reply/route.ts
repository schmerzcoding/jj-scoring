import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
      requestId?: string;
      action?: "complete" | "decline";
      feedbackText?: string;
    };

    const requestId = body.requestId?.trim();
    const action = body.action;
    if (!requestId || (action !== "complete" && action !== "decline")) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: row, error } = await admin
      .from("judge_feedback_requests")
      .select("*")
      .eq("id", requestId)
      .maybeSingle();

    if (error || !row) {
      return NextResponse.json({ error: "Feedback request not found." }, { status: 404 });
    }

    if (row.judge_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (row.status !== "pending") {
      return NextResponse.json(
        { error: "This request has already been answered." },
        { status: 400 }
      );
    }

    if (action === "decline") {
      const { error: updateError } = await admin
        .from("judge_feedback_requests")
        .update({
          status: "declined",
          submitted_at: new Date().toISOString(),
        })
        .eq("id", requestId);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    const feedbackText = body.feedbackText?.trim() ?? "";
    if (feedbackText.length < 10) {
      return NextResponse.json(
        { error: "Please write a bit more feedback (at least 10 characters)." },
        { status: 400 }
      );
    }

    const { error: updateError } = await admin
      .from("judge_feedback_requests")
      .update({
        status: "completed",
        feedback_text: feedbackText,
        submitted_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reply failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
