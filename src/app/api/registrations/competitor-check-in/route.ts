import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canStaffDoor } from "@/lib/permissions";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as { registrationId?: string };
  const registrationId = body.registrationId;

  if (!registrationId) {
    return NextResponse.json({ error: "Missing registration." }, { status: 400 });
  }

  const { data: registration, error: registrationError } = await supabase
    .from("registrations")
    .select("id, competition_id, status, competitor_number")
    .eq("id", registrationId)
    .single();

  if (registrationError || !registration) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const { data: competition } = await supabase
    .from("competitions")
    .select("id, created_by")
    .eq("id", registration.competition_id)
    .single();

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!competition || !profile || !canStaffDoor(user.id, profile.role, competition)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (registration.status !== "approved") {
    return NextResponse.json(
      { error: "Only approved competitors can be checked in." },
      { status: 400 }
    );
  }

  const { data: competitorNumber, error } = await supabase.rpc(
    "check_in_competitor",
    { p_registration_id: registrationId }
  );

  if (error) {
    return NextResponse.json(
      { error: error.message || "Could not assign a competitor number." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    competitorNumber,
    alreadyCheckedIn: registration.competitor_number != null,
  });
}
