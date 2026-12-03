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
      rating?: number;
    };

    const requestId = body.requestId?.trim();
    const rating = body.rating;
    if (!requestId || rating == null || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });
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

    if (row.requester_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (row.status !== "completed" || !row.feedback_text) {
      return NextResponse.json(
        { error: "You can only rate feedback after the judge replies." },
        { status: 400 }
      );
    }

    if (row.rating != null) {
      return NextResponse.json(
        { error: "You have already rated this feedback." },
        { status: 409 }
      );
    }

    const { error: updateError } = await admin
      .from("judge_feedback_requests")
      .update({
        rating,
        rated_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Rating failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
