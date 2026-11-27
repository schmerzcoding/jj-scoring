"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatEuro } from "@/lib/utils";
import type { ManualPassOption } from "@/lib/issue-pass";
import type { AdminUserRow } from "@/lib/admin-users";
import type { EventType } from "@/types/database";

type EventOption = {
  id: string;
  name: string;
  eventType: EventType;
  passOptions: ManualPassOption[];
};

export function IssuePassForm({
  events,
  users,
  readOnly = false,
}: {
  events: EventOption[];
  users: AdminUserRow[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [eventId, setEventId] = useState("");
  const [passKey, setPassKey] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedEvent = events.find((event) => event.id === eventId) ?? null;
  const passOptions = selectedEvent?.passOptions ?? [];
  const selectedPass = passOptions.find((option) => option.key === passKey) ?? null;

  const matchingUsers = useMemo(() => {
    const query = userQuery.trim().toLowerCase();
    const filtered = query
      ? users.filter((user) => {
          const name = user.full_name.toLowerCase();
          const email = user.email.toLowerCase();
          return name.includes(query) || email.includes(query);
        })
      : users;
    return filtered.slice(0, 40);
  }, [userQuery, users]);

  function onEventChange(nextEventId: string) {
    setEventId(nextEventId);
    setPassKey("");
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (readOnly) return;

    if (!eventId || !selectedPass || !userId) {
      setError("Select an event, a pass type, and a user.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/passes/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitionId: eventId,
          userId,
          ticketTypeId: selectedPass.ticketTypeId,
          passType: selectedPass.passType,
          role: selectedPass.role,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        emailSent?: boolean;
        emailWarning?: string;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not issue the pass.");
        return;
      }

      const user = users.find((entry) => entry.id === userId);
      const passLabel = selectedPass.label;
      if (data.emailSent) {
        setSuccess(
          `Issued ${passLabel} to ${user?.full_name ?? "the user"} and sent the confirmation email.`
        );
      } else {
        setSuccess(`Issued ${passLabel} to ${user?.full_name ?? "the user"}.`);
        setError(data.emailWarning ?? "The confirmation email was not sent.");
      }

      setPassKey("");
      setUserId("");
      setUserQuery("");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card
      title="Issue a pass"
      description="Create a paid pass for someone who already has an account and paid you directly. They get a Pass ID, QR code, and the same confirmation email as a platform purchase."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <Select
          label="Event"
          value={eventId}
          onChange={(e) => onEventChange(e.target.value)}
          disabled={readOnly}
          options={[
            { value: "", label: "Select an event..." },
            ...events.map((event) => ({
              value: event.id,
              label: event.name,
            })),
          ]}
        />

        <Select
          label="Pass type"
          value={passKey}
          onChange={(e) => {
            setPassKey(e.target.value);
            setError("");
            setSuccess("");
          }}
          disabled={readOnly || !selectedEvent}
          options={[
            {
              value: "",
              label: selectedEvent ? "Select a pass..." : "Choose an event first",
            },
            ...passOptions.map((option) => ({
              value: option.key,
              label: `${option.label} — ${formatEuro(option.priceCents)}`,
            })),
          ]}
        />

        <div className="space-y-3">
          <Input
            label="Find user"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder="Search by name or email"
            disabled={readOnly}
          />
          <Select
            label="User"
            value={userId}
            onChange={(e) => {
              setUserId(e.target.value);
              setError("");
              setSuccess("");
            }}
            disabled={readOnly}
            options={[
              {
                value: "",
                label:
                  matchingUsers.length === 0
                    ? "No matching users"
                    : "Select a user...",
              },
              ...matchingUsers.map((user) => ({
                value: user.id,
                label: `${user.full_name} · ${user.email}`,
              })),
            ]}
          />
          {userQuery.trim() && users.length > matchingUsers.length && (
            <p className="text-xs text-muted">
              Showing the first {matchingUsers.length} matches. Type more of the
              name or email to narrow the list.
            </p>
          )}
        </div>

        {error && (
          <p className="rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}
        {success && (
          <p className="rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-300">
            {success}
          </p>
        )}

        {!readOnly && (
          <Button type="submit" loading={loading} disabled={loading}>
            Issue pass and send email
          </Button>
        )}
      </form>
    </Card>
  );
}
