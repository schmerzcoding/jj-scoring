import { NextResponse } from "next/server";
import { canPerformAdminWrites } from "@/lib/admin-access";
import { issueManualPass } from "@/lib/issue-pass";
import { createClient } from "@/lib/supabase/server";
import type { RegistrationRole, TicketPassType } from "@/types/database";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!canPerformAdminWrites(profile?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json()) as {
      competitionId?: string;
      userId?: string;
      ticketTypeId?: string | null;
      passType?: TicketPassType | null;
      role?: RegistrationRole | null;
    };

    const competitionId = body.competitionId?.trim();
    const userId = body.userId?.trim();

    if (!competitionId || !userId) {
      return NextResponse.json(
        { error: "Select an event, a pass type, and a user." },
        { status: 400 }
      );
    }

    const result = await issueManualPass({
      competitionId,
      userId,
      ticketTypeId: body.ticketTypeId,
      passType: body.passType,
      role: body.role,
      request,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      purchaseId: result.purchaseId,
      emailSent: result.emailSent,
      emailWarning: result.emailWarning,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not issue the pass.",
      },
      { status: 500 }
    );
  }
}
