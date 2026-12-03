"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import type {
  CompetitorFeedbackItem,
  FeedbackCompetitionOption,
} from "@/lib/judge-feedback";

function statusLabel(status: CompetitorFeedbackItem["status"] | null) {
  if (status === "pending") return "Waiting";
  if (status === "completed") return "Received";
  if (status === "declined") return "Skipped";
  return null;
}

function StarRating({
  value,
  disabled,
  onChange,
}: {
  value: number | null;
  disabled?: boolean;
  onChange?: (rating: number) => void;
}) {
  return (
    <div className="flex gap-1" role="group" aria-label="Feedback rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = value != null && star <= value;
        return (
          <button
            key={star}
            type="button"
            disabled={disabled}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            className={`text-lg leading-none ${
              filled ? "text-amber-300" : "text-white/25"
            } ${disabled ? "cursor-default" : "hover:text-amber-200"}`}
            onClick={() => onChange?.(star)}
          >
            ★
          </button>
        );
      })}
    </div>
  );
}

export function AskFeedbackModal({
  competitions,
  requests,
  onClose,
}: {
  competitions: FeedbackCompetitionOption[];
  requests: CompetitorFeedbackItem[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [competitionId, setCompetitionId] = useState(competitions[0]?.competitionId ?? "");
  const [pendingJudgeId, setPendingJudgeId] = useState<string | null>(null);
  const [ratingPendingId, setRatingPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => competitions.find((row) => row.competitionId === competitionId) ?? null,
    [competitions, competitionId]
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previousOverflow = document.body.style.overflow;
    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  async function requestFeedback(judgeId: string) {
    if (!selected) return;
    setError(null);
    setPendingJudgeId(judgeId);
    try {
      const response = await fetch("/api/feedback/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitionId: selected.competitionId,
          judgeId,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not send the request.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not send the request.");
    } finally {
      setPendingJudgeId(null);
    }
  }

  async function rateFeedback(requestId: string, rating: number) {
    setError(null);
    setRatingPendingId(requestId);
    try {
      const response = await fetch("/api/feedback/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, rating }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save your rating.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not save your rating.");
    } finally {
      setRatingPendingId(null);
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto overscroll-y-contain bg-black/70 px-4 py-6 backdrop-blur-sm sm:px-6 sm:py-10"
      onClick={onClose}
    >
      <div
        className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-surface-overlay shadow-2xl shadow-black/50"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-feedback-title"
      >
        <div className="flex items-start justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="ask-feedback-title" className="text-lg font-semibold text-foreground">
              Ask for feedback
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Request optional notes from a judge you danced for. You can only ask each
              judge once.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            aria-label="Close"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
          {competitions.length === 0 ? (
            <EmptyState
              title="No competitions yet"
              description="Once you have danced in a round, you can request feedback from the judges who scored you."
              compact
            />
          ) : (
            <>
              <Select
                label="Competition"
                value={competitionId}
                onChange={(event) => setCompetitionId(event.target.value)}
                options={competitions.map((row) => ({
                  value: row.competitionId,
                  label: `${row.competitionName} (${row.role})`,
                }))}
              />

              {selected && (
                <div>
                  <p className="mb-2 text-sm text-muted">
                    {selected.reachedCrossedPlacement
                      ? `You can ask ${selected.role} judges who scored you earlier, and ${
                          selected.role === "follower" ? "leader" : "follower"
                        } judges from the final.`
                      : `You can ask ${selected.role} judges who scored you in this competition.`}
                  </p>
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {selected.judges.map((judge) => (
                      <li
                        key={judge.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="font-medium text-foreground">
                            {judge.name}{" "}
                            <span className="font-normal capitalize text-muted">
                              ({judge.role})
                            </span>
                          </p>
                          {judge.status && (
                            <p className="text-xs text-muted">{statusLabel(judge.status)}</p>
                          )}
                        </div>
                        {judge.requested ? (
                          <span className="text-xs text-muted">Requested</span>
                        ) : (
                          <Button
                            size="sm"
                            disabled={pendingJudgeId === judge.id}
                            onClick={() => void requestFeedback(judge.id)}
                          >
                            {pendingJudgeId === judge.id ? "Sending…" : "Ask"}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {requests.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">Your requests</h3>
              <ul className="space-y-3">
                {requests.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border bg-surface-raised/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">{item.judgeName}</p>
                        <p className="text-xs text-muted">{item.competitionName}</p>
                      </div>
                      <span className="text-xs text-muted">{statusLabel(item.status)}</span>
                    </div>
                    {item.feedbackText && (
                      <p className="mt-3 whitespace-pre-wrap text-sm text-foreground">
                        {item.feedbackText}
                      </p>
                    )}
                    {item.status === "completed" && (
                      <div className="mt-3">
                        <p className="mb-1 text-xs text-muted">
                          {item.rating != null
                            ? "Your rating"
                            : "How useful was this feedback?"}
                        </p>
                        <StarRating
                          value={item.rating}
                          disabled={item.rating != null || ratingPendingId === item.id}
                          onChange={(rating) => void rateFeedback(item.id, rating)}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}
