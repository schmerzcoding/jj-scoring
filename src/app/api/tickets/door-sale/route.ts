import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canStaffDoor } from "@/lib/permissions";
import {
  isDoorPaymentMethod,
  recordWalkInSale,
} from "@/lib/walk-in-sale";
import type { RegistrationRole, TicketPassType } from "@/types/database";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    competitionId?: string;
    ticketTypeId?: string | null;
    passType?: TicketPassType | null;
    role?: RegistrationRole | null;
    paymentMethod?: string;
    quantity?: number;
  };

  const competitionId = body.competitionId;
  if (!competitionId) {
    return NextResponse.json({ error: "Missing event." }, { status: 400 });
  }

  if (!isDoorPaymentMethod(body.paymentMethod)) {
    return NextResponse.json(
      { error: "Choose cash or transfer." },
      { status: 400 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const { data: competition } = await supabase
    .from("competitions")
    .select("id, created_by")
    .eq("id", competitionId)
    .single();

  if (!competition || !profile) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (!canStaffDoor(user.id, profile.role, competition)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await recordWalkInSale({
    competitionId,
    recordedBy: user.id,
    ticketTypeId: body.ticketTypeId,
    passType: body.passType,
    role: body.role,
    paymentMethod: body.paymentMethod,
    quantity: body.quantity ?? 1,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}
