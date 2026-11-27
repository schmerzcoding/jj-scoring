import Link from "next/link";
import { TicketCheckInScanner } from "@/components/ticket-check-in-scanner";
import { WalkInSaleForm } from "@/components/walk-in-sale-form";
import type { ManualPassOption } from "@/lib/issue-pass";
import type { WalkInSaleRow } from "@/lib/walk-in-sale";

export function DoorCheckInView({
  backHref,
  backLabel,
  competitionId,
  eventName,
  passOptions,
  recentSales,
  canOperate,
  readOnlyMessage,
}: {
  backHref: string;
  backLabel: string;
  competitionId: string;
  eventName: string;
  passOptions: ManualPassOption[];
  recentSales: WalkInSaleRow[];
  canOperate: boolean;
  readOnlyMessage?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={backHref}
          className="text-sm text-brand-400 hover:text-brand-300 hover:underline"
        >
          &larr; {backLabel}
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-foreground">Door check-in</h1>
        <p className="mt-1 text-muted">{eventName}</p>
      </div>

      {canOperate ? (
        <>
          <TicketCheckInScanner
            competitionId={competitionId}
            eventName={eventName}
          />
          <WalkInSaleForm
            competitionId={competitionId}
            passOptions={passOptions}
            recentSales={recentSales}
          />
        </>
      ) : (
        <p className="rounded-xl border border-border bg-surface-raised p-4 text-sm text-muted">
          {readOnlyMessage ?? "Door check-in is disabled for this account."}
        </p>
      )}
    </div>
  );
}
