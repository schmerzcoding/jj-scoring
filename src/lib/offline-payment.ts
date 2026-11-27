import { createAdminClient } from "@/lib/supabase/admin";
import { resolvePassTypeForPurchase } from "@/lib/ticket-pass";
import { ensureTicketPassCode } from "@/lib/ticket-pass-code";
import { resolveTicketPriceCents } from "@/lib/ticket-pricing";
import { notifyTicketPurchaseConfirmations } from "@/lib/ticket-purchase-notify";
import { ensureTicketQrToken, generateQrToken } from "@/lib/ticket-qr";
import { fetchAllTicketTypes } from "@/lib/ticket-types";
import type { Competition, Registration, TicketType } from "@/types/database";

function ticketTypeForRole(
  ticketTypes: TicketType[],
  role: Registration["role"]
): TicketType | undefined {
  return (
    ticketTypes.find((type) => type.is_active && type.role === role) ??
    ticketTypes.find((type) => type.is_active && type.pass_type === "jj_pass") ??
    ticketTypes.find((type) => type.is_active)
  );
}

export async function recordOfflineCompetitionPayment(
  registration: Pick<Registration, "id" | "competition_id" | "user_id" | "role" | "status">,
  competition: Pick<
    Competition,
    | "id"
    | "event_type"
    | "ticket_price_cents"
    | "leader_price_cents"
    | "follower_price_cents"
  >,
  request?: Request
): Promise<{ ok: true; purchaseId: string } | { ok: false; error: string }> {
  if (registration.status !== "approved") {
    return { ok: false, error: "Only approved registrations can be marked as paid." };
  }

  const admin = createAdminClient();
  const ticketTypes = await fetchAllTicketTypes(admin, competition.id);
  const ticketType = ticketTypeForRole(ticketTypes, registration.role);
  const passType =
    ticketType?.pass_type ??
    resolvePassTypeForPurchase(competition.event_type, registration.role);
  const amountCents =
    ticketType?.price_cents ??
    resolveTicketPriceCents(competition, registration.role) ??
    0;

  const { data: existingPaid } = await admin
    .from("ticket_purchases")
    .select("id")
    .eq("competition_id", competition.id)
    .eq("user_id", registration.user_id)
    .eq("status", "paid")
    .eq("role", registration.role)
    .maybeSingle();

  if (existingPaid) {
    await ensureTicketQrToken(admin, existingPaid.id);
    await ensureTicketPassCode(admin, existingPaid.id);
    return { ok: true, purchaseId: existingPaid.id };
  }

  const { data: pendingPurchase } = await admin
    .from("ticket_purchases")
    .select("id, qr_token")
    .eq("competition_id", competition.id)
    .eq("user_id", registration.user_id)
    .eq("status", "pending")
    .eq("role", registration.role)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const now = new Date().toISOString();
  let purchaseId = pendingPurchase?.id;

  if (purchaseId) {
    const { error: updateError } = await admin
      .from("ticket_purchases")
      .update({
        status: "paid",
        pass_type: passType,
        ticket_type_id: ticketType?.id ?? null,
        amount_cents: amountCents,
        qr_token: pendingPurchase?.qr_token ?? generateQrToken(),
        payment_method: "offline",
        purchased_at: now,
      })
      .eq("id", purchaseId);

    if (updateError) {
      return { ok: false, error: updateError.message };
    }
  } else {
    const { data: inserted, error: insertError } = await admin
      .from("ticket_purchases")
      .insert({
        competition_id: competition.id,
        user_id: registration.user_id,
        ticket_type_id: ticketType?.id ?? null,
        role: registration.role,
        pass_type: passType,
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
      return { ok: false, error: insertError?.message ?? "Could not record payment." };
    }

    purchaseId = inserted.id;
  }

  await ensureTicketQrToken(admin, purchaseId);
  await ensureTicketPassCode(admin, purchaseId);
  await notifyTicketPurchaseConfirmations([purchaseId], request);

  return { ok: true, purchaseId };
}
