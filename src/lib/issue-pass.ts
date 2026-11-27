import { createAdminClient } from "@/lib/supabase/admin";
import { isCompetitionEvent } from "@/lib/events";
import { formatPassTypeLabel, resolvePassTypeForPurchase } from "@/lib/ticket-pass";
import { ensureTicketPassCode } from "@/lib/ticket-pass-code";
import { resolveTicketPriceCents } from "@/lib/ticket-pricing";
import { notifyTicketPurchaseConfirmations } from "@/lib/ticket-purchase-notify";
import { ensureTicketQrToken, generateQrToken } from "@/lib/ticket-qr";
import { getTicketTypeLabel } from "@/lib/ticket-types";
import type {
  Competition,
  RegistrationRole,
  TicketPassType,
  TicketType,
} from "@/types/database";

export type ManualPassOption = {
  key: string;
  ticketTypeId: string | null;
  passType: TicketPassType;
  role: RegistrationRole | null;
  label: string;
  priceCents: number;
};

export function passOptionsForEvent(
  event: Pick<
    Competition,
    | "event_type"
    | "ticket_price_cents"
    | "leader_price_cents"
    | "follower_price_cents"
  >,
  ticketTypes: TicketType[]
): ManualPassOption[] {
  const activeTypes = ticketTypes
    .filter((type) => type.is_active && type.price_cents >= 0)
    .sort((a, b) => a.sort_order - b.sort_order);

  if (activeTypes.length > 0) {
    return activeTypes.map((type) => ({
      key: type.id,
      ticketTypeId: type.id,
      passType: type.pass_type,
      role: type.role,
      label: getTicketTypeLabel(type, formatPassTypeLabel(type.pass_type, type.role)),
      priceCents: type.price_cents,
    }));
  }

  if (isCompetitionEvent(event.event_type)) {
    const options: ManualPassOption[] = [];
    if (event.leader_price_cents != null && event.leader_price_cents >= 0) {
      options.push({
        key: "legacy:jj_pass:leader",
        ticketTypeId: null,
        passType: "jj_pass",
        role: "leader",
        label: formatPassTypeLabel("jj_pass", "leader"),
        priceCents: event.leader_price_cents,
      });
    }
    if (event.follower_price_cents != null && event.follower_price_cents >= 0) {
      options.push({
        key: "legacy:jj_pass:follower",
        ticketTypeId: null,
        passType: "jj_pass",
        role: "follower",
        label: formatPassTypeLabel("jj_pass", "follower"),
        priceCents: event.follower_price_cents,
      });
    }
    if (options.length > 0) return options;
  }

  const fallbackPrice = resolveTicketPriceCents(event, null) ?? 0;
  const passType = resolvePassTypeForPurchase(event.event_type);
  return [
    {
      key: `legacy:${passType}:none`,
      ticketTypeId: null,
      passType,
      role: null,
      label: formatPassTypeLabel(passType),
      priceCents: fallbackPrice,
    },
  ];
}

export async function issueManualPass({
  competitionId,
  userId,
  ticketTypeId,
  passType,
  role,
  request,
}: {
  competitionId: string;
  userId: string;
  ticketTypeId?: string | null;
  passType?: TicketPassType | null;
  role?: RegistrationRole | null;
  request?: Request;
}): Promise<
  | { ok: true; purchaseId: string; emailSent: boolean; emailWarning?: string }
  | { ok: false; error: string }
> {
  const admin = createAdminClient();

  const { data: competition, error: competitionError } = await admin
    .from("competitions")
    .select("*")
    .eq("id", competitionId)
    .single();

  if (competitionError || !competition) {
    return { ok: false, error: "Event not found." };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("id", userId)
    .single();

  if (profileError || !profile) {
    return { ok: false, error: "User not found." };
  }

  const resolvedTicketTypeId = ticketTypeId ?? null;
  let resolvedPassType = passType ?? null;
  let resolvedRole = role ?? null;
  let amountCents = 0;

  if (resolvedTicketTypeId) {
    const { data: ticketType } = await admin
      .from("ticket_types")
      .select("*")
      .eq("id", resolvedTicketTypeId)
      .eq("competition_id", competitionId)
      .maybeSingle();

    if (!ticketType) {
      return { ok: false, error: "That pass type does not belong to this event." };
    }

    resolvedPassType = ticketType.pass_type;
    resolvedRole = ticketType.role;
    amountCents = ticketType.price_cents;
  } else {
    resolvedPassType =
      resolvedPassType ??
      resolvePassTypeForPurchase(competition.event_type, resolvedRole);
    amountCents = resolveTicketPriceCents(competition, resolvedRole) ?? 0;
  }

  if (isCompetitionEvent(competition.event_type) && resolvedPassType === "jj_pass") {
    if (resolvedRole !== "leader" && resolvedRole !== "follower") {
      return { ok: false, error: "Choose leader or follower for a J&J pass." };
    }
  }

  const { data: existingPaid } = await admin
    .from("ticket_purchases")
    .select("id, ticket_type_id, pass_type, role")
    .eq("competition_id", competitionId)
    .eq("user_id", userId)
    .eq("status", "paid");

  const alreadyOwns = (existingPaid ?? []).some((purchase) => {
    if (resolvedTicketTypeId) {
      return purchase.ticket_type_id === resolvedTicketTypeId;
    }
    return purchase.pass_type === resolvedPassType && purchase.role === resolvedRole;
  });

  if (alreadyOwns) {
    return { ok: false, error: "This user already has that pass for this event." };
  }

  if (isCompetitionEvent(competition.event_type) && resolvedRole) {
    const registrationResult = await syncCompetitionRegistration(
      admin,
      competitionId,
      userId,
      resolvedRole,
      profile.full_name
    );
    if (!registrationResult.ok) return registrationResult;
  }

  const now = new Date().toISOString();
  const { data: inserted, error: insertError } = await admin
    .from("ticket_purchases")
    .insert({
      competition_id: competitionId,
      user_id: userId,
      ticket_type_id: resolvedTicketTypeId,
      role: resolvedRole,
      pass_type: resolvedPassType ?? "standard",
      amount_cents: amountCents,
      currency: "EUR",
      status: "paid",
      qr_token: generateQrToken(),
      payment_method: "offline",
      purchased_at: now,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return { ok: false, error: insertError?.message ?? "Could not create the pass." };
  }

  await ensureTicketQrToken(admin, inserted.id);
  await ensureTicketPassCode(admin, inserted.id);
  const notifyResult = await notifyTicketPurchaseConfirmations([inserted.id], request);

  return {
    ok: true,
    purchaseId: inserted.id,
    emailSent: notifyResult.sent,
    emailWarning: notifyResult.sent
      ? undefined
      : notifyResult.error ?? "The pass was created, but the confirmation email was not sent.",
  };
}

async function syncCompetitionRegistration(
  admin: ReturnType<typeof createAdminClient>,
  competitionId: string,
  userId: string,
  role: RegistrationRole,
  displayName: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existing } = await admin
    .from("registrations")
    .select("id, role, status")
    .eq("competition_id", competitionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    if (existing.role !== role) {
      return {
        ok: false,
        error: `This user is already registered as a ${existing.role}. Issue a ${existing.role} pass, or update their registration first.`,
      };
    }

    if (existing.status !== "approved") {
      const { error } = await admin
        .from("registrations")
        .update({
          status: "approved",
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", existing.id);

      if (error) return { ok: false, error: error.message };
    }

    return { ok: true };
  }

  const { error } = await admin.from("registrations").insert({
    competition_id: competitionId,
    user_id: userId,
    role,
    status: "approved",
    display_name: displayName,
    reviewed_at: new Date().toISOString(),
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
