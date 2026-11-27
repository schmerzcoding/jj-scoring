import { createAdminClient } from "@/lib/supabase/admin";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { passOptionsForEvent } from "@/lib/issue-pass";
import { formatPassTypeLabel } from "@/lib/ticket-pass";
import { fetchAllTicketTypes } from "@/lib/ticket-types";
import type {
  RegistrationRole,
  TicketPassType,
  TicketPaymentMethod,
} from "@/types/database";

export type DoorPaymentMethod = Extract<TicketPaymentMethod, "cash" | "transfer">;

const DOOR_PAYMENT_METHODS: DoorPaymentMethod[] = ["cash", "transfer"];

export function isDoorPaymentMethod(
  value: string | undefined
): value is DoorPaymentMethod {
  return value === "cash" || value === "transfer";
}

export function paymentMethodLabel(method: TicketPaymentMethod): string {
  switch (method) {
    case "cash":
      return "Cash";
    case "transfer":
      return "Transfer";
    case "offline":
      return "Offline";
    default:
      return "Online";
  }
}

export type WalkInSaleRow = {
  id: string;
  purchasedAt: string;
  amountCents: number;
  paymentMethod: TicketPaymentMethod;
  ticketLabel: string;
};

export async function fetchWalkInSales(
  supabase: AppSupabaseClient,
  competitionId: string
): Promise<WalkInSaleRow[]> {
  const { data: purchases, error } = await supabase
    .from("ticket_purchases")
    .select(
      "id, purchased_at, amount_cents, payment_method, pass_type, role, ticket_type_id"
    )
    .eq("competition_id", competitionId)
    .eq("is_walk_in", true)
    .eq("status", "paid")
    .order("purchased_at", { ascending: false })
    .limit(40);

  if (error || !purchases?.length) return [];

  const typeIds = [
    ...new Set(
      purchases
        .map((purchase) => purchase.ticket_type_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const { data: ticketTypes } =
    typeIds.length > 0
      ? await supabase.from("ticket_types").select("id, name").in("id", typeIds)
      : { data: [] as { id: string; name: string }[] };

  const typeNameById = new Map(
    ticketTypes?.map((type) => [type.id, type.name]) ?? []
  );

  return purchases.map((purchase) => ({
    id: purchase.id,
    purchasedAt: purchase.purchased_at,
    amountCents: purchase.amount_cents,
    paymentMethod: purchase.payment_method,
    ticketLabel: purchase.ticket_type_id
      ? (typeNameById.get(purchase.ticket_type_id)?.trim() ||
        formatPassTypeLabel(purchase.pass_type, purchase.role))
      : formatPassTypeLabel(purchase.pass_type, purchase.role),
  }));
}

export async function recordWalkInSale({
  competitionId,
  recordedBy,
  ticketTypeId,
  passType,
  role,
  paymentMethod,
  quantity,
}: {
  competitionId: string;
  recordedBy: string;
  ticketTypeId?: string | null;
  passType?: TicketPassType | null;
  role?: RegistrationRole | null;
  paymentMethod: DoorPaymentMethod;
  quantity: number;
}): Promise<
  | { ok: true; recordedCount: number; amountCents: number; ticketLabel: string }
  | { ok: false; error: string }
> {
  if (!DOOR_PAYMENT_METHODS.includes(paymentMethod)) {
    return { ok: false, error: "Choose cash or transfer." };
  }

  const count = Math.floor(quantity);
  if (count < 1 || count > 20) {
    return { ok: false, error: "Quantity must be between 1 and 20." };
  }

  const admin = createAdminClient();
  const { data: competition, error: competitionError } = await admin
    .from("competitions")
    .select("*")
    .eq("id", competitionId)
    .single();

  if (competitionError || !competition) {
    return { ok: false, error: "Event not found." };
  }

  const ticketTypes = await fetchAllTicketTypes(admin, competitionId);
  const options = passOptionsForEvent(competition, ticketTypes);
  const selected = options.find((option) => {
    if (ticketTypeId) return option.ticketTypeId === ticketTypeId;
    return option.passType === passType && option.role === (role ?? null);
  });

  if (!selected) {
    return { ok: false, error: "Choose a ticket type." };
  }

  const resolvedTicketTypeId = selected.ticketTypeId;
  const resolvedPassType = selected.passType;
  const resolvedRole = selected.role;
  const amountCents = selected.priceCents;
  const ticketLabel = selected.label;

  const now = new Date().toISOString();
  const rows = Array.from({ length: count }, () => ({
    competition_id: competitionId,
    user_id: null,
    ticket_type_id: resolvedTicketTypeId,
    role: resolvedRole,
    pass_type: resolvedPassType,
    amount_cents: amountCents,
    currency: "EUR" as const,
    status: "paid" as const,
    payment_method: paymentMethod,
    is_walk_in: true,
    recorded_by: recordedBy,
    purchased_at: now,
    checked_in_at: now,
    checked_in_by: recordedBy,
  }));

  const { error: insertError } = await admin.from("ticket_purchases").insert(rows);

  if (insertError) {
    return { ok: false, error: insertError.message };
  }

  return {
    ok: true,
    recordedCount: count,
    amountCents: amountCents * count,
    ticketLabel,
  };
}
