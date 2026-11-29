import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { EventTypeBadge } from "@/components/event-type-badge";
import { EventWorkshopSummary } from "@/components/event-workshop-summary";
import { Button } from "@/components/ui/button";
import { formatEventSchedule } from "@/lib/utils";
import { getCountryName } from "@/lib/countries";
import { canPurchaseEventTicket, canRegisterForCompetitions } from "@/lib/auth";
import { formatPassTypeLabel } from "@/lib/ticket-pass";
import {
  eventHasAnyPaidTickets,
  fetchActiveTicketTypes,
  getOwnedTicketTypeIds,
  getTicketTypeLabel,
} from "@/lib/ticket-types";
import {
  competitionUsesApplyBeforePay,
  filterConfirmedRegistrations,
  isRegistrationConfirmed,
  userHasPaidCompetitionPass,
} from "@/lib/competition-registration";
import {
  filterAvailableTicketTypes,
  getUserPassEntitlementsForBundle,
  type PassEntitlements,
} from "@/lib/pass-bundle";
import { RegistrationForm } from "./registration-form";
import { TicketPurchaseForm } from "@/components/ticket-purchase-form";
import { TicketCartForm } from "@/components/ticket-cart-form";
import { CompetitionPaymentForm } from "@/components/competition-payment-form";
import { CheckoutSuccessSync } from "@/components/checkout-success-sync";
import { Leaderboard } from "@/components/leaderboard";
import { getPublishedRoundLeaderboards } from "@/lib/leaderboard-server";
import { canViewPublicCompetitionPage } from "@/lib/competition-access";
import { isCompetitionEvent } from "@/lib/events";
import type { ParticipantRow } from "@/lib/leaderboard";
import type { TicketPurchase } from "@/types/database";

export default async function CompetitionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checkout?: string; session_id?: string }>;
}) {
  const { id } = await params;
  const { checkout, session_id: sessionId } = await searchParams;
  const supabase = await createClient();

  const { data: competition } = await supabase
    .from("competitions")
    .select("*")
    .eq("id", id)
    .single();

  if (!competition) notFound();

  const {
    data: { user: viewer },
  } = await supabase.auth.getUser();

  let viewerProfile: { role: import("@/types/database").UserRole } | null = null;
  if (viewer) {
    const { data } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", viewer.id)
      .single();
    viewerProfile = data;
  }

  let isAssignedJudge = false;
  if (viewer && isCompetitionEvent(competition.event_type)) {
    const { data: judgeRow } = await supabase
      .from("competition_judges")
      .select("id")
      .eq("competition_id", id)
      .eq("judge_id", viewer.id)
      .maybeSingle();
    isAssignedJudge = Boolean(judgeRow);
  }

  const isEventOrganizer = Boolean(viewer && competition.created_by === viewer.id);

  if (
    !canViewPublicCompetitionPage(competition, viewerProfile?.role, {
      isAssignedJudge,
      isEventOrganizer,
    })
  ) {
    notFound();
  }

  const isCompetition = isCompetitionEvent(competition.event_type);
  const ticketTypes = await fetchActiveTicketTypes(supabase, id);
  const hasPaidTickets = eventHasAnyPaidTickets(competition, ticketTypes);
  const applyBeforePay = competitionUsesApplyBeforePay(competition, hasPaidTickets);
  const usesTicketTypeCatalog = ticketTypes.some(
    (type) => type.is_active && type.price_cents > 0
  );

  const user = viewer;

  let userProfile = null;
  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("role, profile_completed")
      .eq("id", user.id)
      .single();
    userProfile = data;
  }

  let existingRegistration = null;
  if (user) {
    const { data } = await supabase
      .from("registrations")
      .select("*")
      .eq("competition_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    existingRegistration = data;
  }

  let paidTicketPurchases: TicketPurchase[] = [];

  if (user) {
    const { data } = await supabase
      .from("ticket_purchases")
      .select("*")
      .eq("competition_id", id)
      .eq("user_id", user.id)
      .eq("status", "paid")
      .order("purchased_at", { ascending: false });
    paidTicketPurchases = data ?? [];
  }

  const ownedTypeIds = getOwnedTicketTypeIds(paidTicketPurchases);
  let passEntitlements: PassEntitlements | null = null;

  if (user) {
    const bundle = await getUserPassEntitlementsForBundle(supabase, user.id, id);
    passEntitlements = bundle.entitlements;
  }

  const availableTicketTypes = filterAvailableTicketTypes(
    ticketTypes,
    ownedTypeIds,
    passEntitlements
  );
  const canBuyMoreTickets = availableTicketTypes.length > 0;
  const typeNameById = new Map(ticketTypes.map((type) => [type.id, type.name]));

  const { data: rounds } = await supabase
    .from("rounds")
    .select("*")
    .eq("competition_id", id)
    .order("order_index");

  const { data: approvedRegistrations } = await supabase
    .from("registrations")
    .select("*")
    .eq("competition_id", id)
    .eq("status", "approved");

  const { data: competitionPaidPurchases } = await supabase
    .from("ticket_purchases")
    .select("*")
    .eq("competition_id", id)
    .eq("status", "paid");

  const confirmedRegistrations = filterConfirmedRegistrations(
    approvedRegistrations ?? [],
    competitionPaidPurchases ?? [],
    applyBeforePay
  );

  const userIds = [...new Set(confirmedRegistrations.map((r) => r.user_id))];
  const { data: profiles } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, full_name").in("id", userIds)
      : { data: [] as { id: string; full_name: string }[] };

  const profileById = new Map(profiles?.map((p) => [p.id, p]) ?? []);
  const participants: ParticipantRow[] = confirmedRegistrations.map((registration) => ({
    id: registration.id,
    role: registration.role,
    display_name: registration.display_name,
    competitor_number: registration.competitor_number,
    profile: profileById.get(registration.user_id) ?? null,
  }));

  const registrationConfirmed =
    existingRegistration != null &&
    isRegistrationConfirmed(existingRegistration, paidTicketPurchases, applyBeforePay);

  const awaitingPayment =
    applyBeforePay &&
    existingRegistration?.status === "approved" &&
    !userHasPaidCompetitionPass(paidTicketPurchases, existingRegistration.role);

  const publishedLeaderboards = await getPublishedRoundLeaderboards(
    supabase,
    id,
    rounds ?? [],
    participants
  );

  const hasPublishedRounds = (rounds ?? []).some(
    (round) => round.leaderboard_published
  );
  const hasCompletedRounds = (rounds ?? []).some(
    (round) => round.status === "completed"
  );

  return (
    <div className="space-y-8">
      {checkout === "success" && sessionId && (
        <CheckoutSuccessSync sessionId={sessionId} />
      )}
      {checkout === "success" && (
        <div className="alert-banner">
          Payment received. Your ticket{paidTicketPurchases.length === 1 ? "" : "s"} confirmed
          {isCompetition && applyBeforePay
            ? " and your registration is now confirmed."
            : isCompetition
              ? " and your registration is pending approval."
              : "."}
        </div>
      )}
      {checkout === "cancelled" && (
        <div className="alert-banner alert-banner-muted">
          Checkout was cancelled. You can try again when you are ready.
        </div>
      )}

      {competition.banner_url && (
        <div className="overflow-hidden rounded-2xl border border-border shadow-lg shadow-black/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={competition.banner_url}
            alt=""
            className="aspect-[3/1] w-full object-cover"
          />
        </div>
      )}

      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold text-foreground">
                {competition.name}
              </h1>
              <EventTypeBadge type={competition.event_type ?? "competition"} />
            </div>
            {competition.description && (
              <p className="mt-2 text-muted">{competition.description}</p>
            )}
          </div>
          <StatusBadge status={competition.status} />
        </div>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          {competition.country_code && (
            <span>{getCountryName(competition.country_code)}</span>
          )}
          {competition.location && <span>{competition.location}</span>}
          <span>
            {formatEventSchedule(
              competition.event_date,
              competition.start_time,
              competition.event_end_date,
              competition.end_time
            )}
          </span>
        </div>
        <div className="mt-4">
          <EventWorkshopSummary event={competition} />
        </div>
      </div>

      {competition.registration_open &&
        user &&
        !isCompetition &&
        hasPaidTickets &&
        canBuyMoreTickets &&
        canPurchaseEventTicket(userProfile, isCompetition) &&
        usesTicketTypeCatalog && (
          <TicketCartForm
            eventId={id}
            eventName={competition.name}
            ticketTypes={ticketTypes}
            ownedTypeIds={ownedTypeIds}
            passFeesToBuyer={competition.pass_fees_to_buyer ?? false}
            passEntitlements={passEntitlements}
          />
        )}

      {competition.registration_open &&
        user &&
        !isCompetition &&
        hasPaidTickets &&
        canBuyMoreTickets &&
        canPurchaseEventTicket(userProfile, isCompetition) &&
        !usesTicketTypeCatalog && (
          <TicketPurchaseForm event={competition} />
        )}

      {!isCompetition &&
        hasPaidTickets &&
        !competition.registration_open &&
        paidTicketPurchases.length === 0 && (
          <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
            <h2 className="font-semibold text-foreground">Tickets</h2>
            <p className="mt-2 text-sm text-muted">
              Ticket sales are not open for this event yet.
            </p>
          </div>
        )}

      {!hasPaidTickets &&
        !isCompetition &&
        competition.status === "open" &&
        paidTicketPurchases.length === 0 && (
          <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
            <h2 className="font-semibold text-foreground">Free event</h2>
            <p className="mt-2 text-sm text-muted">
              No ticket purchase is required for this event.
            </p>
          </div>
        )}

      {competition.registration_open &&
        user &&
        !isCompetition &&
        hasPaidTickets &&
        canBuyMoreTickets &&
        userProfile &&
        !canPurchaseEventTicket(userProfile, isCompetition) && (
          <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
            <h2 className="font-semibold text-foreground">Buy a ticket</h2>
            <p className="mt-2 text-sm text-muted">
              {isCompetition
                ? "Complete your dancer profile before purchasing a ticket."
                : "Your account cannot purchase tickets for this event."}
            </p>
            {isCompetition && (
              <Link href="/profile/setup" className="mt-4 inline-block">
                <Button>Complete profile</Button>
              </Link>
            )}
          </div>
        )}

      {competition.registration_open && !user && !isCompetition && hasPaidTickets && (
        <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
          <h2 className="font-semibold text-foreground">Tickets available</h2>
          <p className="mt-2 text-sm text-muted">Log in or create an account to buy a ticket.</p>
          <div className="mt-4 flex gap-3">
            <Link href="/login">
              <Button>Log in</Button>
            </Link>
            <Link href="/signup">
              <Button variant="secondary">Sign up</Button>
            </Link>
          </div>
        </div>
      )}

      {isCompetition && competition.registration_open && !user && (
        <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
          <h2 className="font-semibold text-foreground">Register for this competition</h2>
          <p className="mt-2 text-sm text-muted">
            Log in or create an account to apply as a leader or follower.
          </p>
          <div className="mt-4 flex gap-3">
            <Link href="/login">
              <Button>Log in</Button>
            </Link>
            <Link href="/signup">
              <Button variant="secondary">Sign up</Button>
            </Link>
          </div>
        </div>
      )}

      {paidTicketPurchases.length > 0 && (
        <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
          <h2 className="font-semibold text-foreground">
            Your ticket{paidTicketPurchases.length === 1 ? "" : "s"}
          </h2>
          <div className="mt-4 space-y-3">
            {paidTicketPurchases.map((purchase) => {
              const passLabel = getTicketTypeLabel(
                purchase.ticket_type_id
                  ? { name: typeNameById.get(purchase.ticket_type_id) ?? "" }
                  : null,
                formatPassTypeLabel(purchase.pass_type ?? "standard", purchase.role)
              );

              return (
                <div
                  key={purchase.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface-raised/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-foreground">{passLabel}</p>
                    <p className="mt-1 text-sm text-muted">Payment confirmed</p>
                  </div>
                  <Link href={`/profile/tickets/${purchase.id}`}>
                    <Button size="sm">View QR code</Button>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isCompetition &&
        competition.registration_open &&
        user &&
        !existingRegistration &&
        canRegisterForCompetitions(userProfile) &&
        (!hasPaidTickets || applyBeforePay) && (
          <RegistrationForm
            competitionId={id}
            requiresPaymentAfterApproval={applyBeforePay}
          />
        )}

      {isCompetition &&
        competition.registration_open &&
        user &&
        !existingRegistration &&
        userProfile &&
        !canRegisterForCompetitions(userProfile) &&
        (!hasPaidTickets || applyBeforePay) && (
          <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
            <h2 className="font-semibold text-foreground">Register for this competition</h2>
            <p className="mt-2 text-sm text-muted">
              Complete your dancer profile before signing up for a competition.
            </p>
            <Link href="/profile/setup" className="mt-4 inline-block">
              <Button>Complete profile</Button>
            </Link>
          </div>
        )}

      {isCompetition && awaitingPayment && competition.registration_open && (
        <CompetitionPaymentForm
          event={competition}
          role={existingRegistration.role}
          passEntitlements={passEntitlements}
        />
      )}

      {isCompetition && existingRegistration && (
        <div className="rounded-2xl border border-border bg-surface-overlay p-6 shadow-lg shadow-black/20">
          <h2 className="font-semibold text-foreground">Your Registration</h2>
          <div className="mt-3 flex items-center gap-4">
            <span className="text-sm capitalize text-muted">
              Role: {existingRegistration.role}
            </span>
            <StatusBadge status={existingRegistration.status} />
          </div>
          {existingRegistration.status === "pending" && (
            <p className="mt-2 text-sm text-muted">
              {applyBeforePay
                ? "Your application is pending organizer review. You'll receive an email if you're approved."
                : "Your registration is pending admin approval."}
            </p>
          )}
          {existingRegistration.status === "approved" && applyBeforePay && !registrationConfirmed && (
            <p className="mt-2 text-sm text-muted">
              Your application was approved. Complete payment below to confirm your spot.
            </p>
          )}
          {registrationConfirmed && (
            <p className="mt-2 text-sm text-emerald-400">
              Your registration is confirmed. You&apos;re all set to compete.
            </p>
          )}
          {existingRegistration.status === "rejected" && (
            <div className="mt-2 space-y-2 text-sm text-muted">
              <p>Your application was not approved for this competition.</p>
              {existingRegistration.rejection_reason && (
                <div className="rounded-xl border border-border bg-surface-raised/60 p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">
                    Message from the organizer
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-foreground">
                    {existingRegistration.rejection_reason}
                  </p>
                </div>
              )}
            </div>
          )}
          {existingRegistration.status === "withdrawn" && (
            <p className="mt-2 text-sm text-muted">
              You are no longer registered for this competition. Contact the organizer if
              you have questions.
            </p>
          )}
        </div>
      )}

      {isCompetition && rounds && rounds.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold text-foreground">Rounds</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rounds.map((round) => (
              <div
                key={round.id}
                className="rounded-xl border border-border bg-surface-overlay p-4 transition-colors hover:border-brand-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{round.name}</span>
                  <StatusBadge status={round.status} />
                </div>
                <p className="mt-1 text-xs capitalize text-muted">
                  {round.role_type}
                </p>
                {round.leaderboard_published && (
                  <p className="mt-2 text-xs font-medium text-emerald-400">
                    Results published
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {isCompetition &&
        (hasPublishedRounds || hasCompletedRounds || publishedLeaderboards.length > 0) && (
        <div className="space-y-6">
          <h2 className="text-xl font-semibold text-foreground">Results</h2>
          {publishedLeaderboards.length === 0 ? (
            <p className="text-sm text-muted">
              {hasCompletedRounds
                ? "Results are being finalized. Check back soon."
                : "Results will appear here once rounds are completed."}
            </p>
          ) : (
            publishedLeaderboards.map(({ round, entries }) => (
              <Leaderboard
                key={round.id}
                title={round.name}
                entries={entries}
                showAdvanced={false}
                scoringFormat={round.scoring_format ?? "placement"}
                roundName={round.name}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
