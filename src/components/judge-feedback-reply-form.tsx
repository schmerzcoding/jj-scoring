"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function JudgeFeedbackReplyForm({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(action: "complete" | "decline") {
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/feedback/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          action,
          feedbackText: text,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save your reply.");
        return;
      }
      router.push("/judge");
      router.refresh();
    } catch {
      setError("Could not save your reply.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface-overlay p-6">
      <label className="block text-sm font-medium text-muted-foreground" htmlFor="feedback-text">
        Your notes
      </label>
      <textarea
        id="feedback-text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        className="block w-full rounded-xl border border-border bg-surface-raised px-3 py-2.5 text-sm text-foreground shadow-inner shadow-black/10 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/30"
        placeholder="What stood out, what to work on, and anything else you’d tell this dancer…"
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          loading={saving}
          disabled={saving}
          onClick={() => void submit("complete")}
        >
          Send feedback
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          onClick={() => void submit("decline")}
        >
          Skip this request
        </Button>
      </div>
      <p className="text-xs text-muted">
        Feedback is optional. Skipping lets the dancer know you won’t be sending notes.
      </p>
    </div>
  );
}
