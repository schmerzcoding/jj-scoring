import { NextResponse } from "next/server";
import { recordOfflineCompetitionPayment } from "@/lib/offline-payment";
import { canManageEvent } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { registrationId?: string };
    const registrationId = body.registrationId?.trim();

    if (!registrationId) {
      return NextResponse.json({ error: "Missing registration id." }, { status: 400 });
    }

    const { data: registration, error: registrationError } = await supabase
      .from("registrations")
      .select("*")
      .eq("id", registrationId)
      .single();

    if (registrationError || !registration) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }

    const { data: competition, error: competitionError } = await supabase
      .from("competitions")
      .select("*")
      .eq("id", registration.competition_id)
      .single();

    if (competitionError || !competition) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!canManageEvent(user.id, profile?.role, competition)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await recordOfflineCompetitionPayment(
      registration,
      competition,
      request
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ ok: true, purchaseId: result.purchaseId });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Could not confirm offline payment.",
      },
      { status: 500 }
    );
  }
}
