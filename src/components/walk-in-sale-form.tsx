"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatEuro } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/walk-in-sale";
import type { ManualPassOption } from "@/lib/issue-pass";
import type { WalkInSaleRow } from "@/lib/walk-in-sale";

export function WalkInSaleForm({
  competitionId,
  passOptions,
  recentSales,
}: {
  competitionId: string;
  passOptions: ManualPassOption[];
  recentSales: WalkInSaleRow[];
}) {
  const router = useRouter();
  const [passKey, setPassKey] = useState(passOptions[0]?.key ?? "");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">("cash");
  const [quantity, setQuantity] = useState("1");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedPass = passOptions.find((option) => option.key === passKey) ?? null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedPass) {
      setError("Choose a ticket type.");
      return;
    }

    const parsedQuantity = Number.parseInt(quantity, 10);
    if (!Number.isFinite(parsedQuantity) || parsedQuantity < 1) {
      setError("Enter how many tickets were sold.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/tickets/door-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitionId,
          ticketTypeId: selectedPass.ticketTypeId,
          passType: selectedPass.passType,
          role: selectedPass.role,
          paymentMethod,
          quantity: parsedQuantity,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        recordedCount?: number;
        amountCents?: number;
        ticketLabel?: string;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not record the sale.");
        return;
      }

      const count = data.recordedCount ?? parsedQuantity;
      const total = data.amountCents ?? selectedPass.priceCents * count;
      setSuccess(
        `Recorded ${count} × ${data.ticketLabel ?? selectedPass.label} (${paymentMethodLabel(paymentMethod)}, ${formatEuro(total)}).`
      );
      setQuantity("1");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card
      title="Door sale"
      description="Record a ticket sold at reception. No name or account — cash or transfer only, for sales totals."
    >
      {passOptions.length === 0 ? (
        <p className="text-sm text-muted">
          This event has no ticket types yet. Add them in event settings before recording door
          sales.
        </p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Select
            label="Ticket type"
            value={passKey}
            onChange={(e) => setPassKey(e.target.value)}
            options={passOptions.map((option) => ({
              value: option.key,
              label: `${option.label} · ${formatEuro(option.priceCents)}`,
            }))}
          />
          <Select
            label="Payment"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as "cash" | "transfer")
            }
            options={[
              { value: "cash", label: "Cash" },
              { value: "transfer", label: "Transfer" },
            ]}
          />
          <Input
            label="Quantity"
            type="number"
            min="1"
            max="20"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-28"
          />
          {error && <p className="text-sm text-red-400">{error}</p>}
          {success && <p className="text-sm text-emerald-400">{success}</p>}
          <Button type="submit" loading={loading}>
            Record sale
          </Button>
        </form>
      )}

      {recentSales.length > 0 && (
        <div className="mt-6 border-t border-border pt-4">
          <h3 className="text-sm font-medium text-foreground">Recent door sales</h3>
          <ul className="mt-3 divide-y divide-border">
            {recentSales.map((sale) => (
              <li
                key={sale.id}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div>
                  <p className="text-foreground">{sale.ticketLabel}</p>
                  <p className="text-xs text-muted">
                    {paymentMethodLabel(sale.paymentMethod)} · walk-in
                  </p>
                </div>
                <p className="shrink-0 font-medium text-foreground">
                  {formatEuro(sale.amountCents)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
