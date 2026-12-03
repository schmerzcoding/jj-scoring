"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AskFeedbackModal } from "@/components/ask-feedback-modal";
import type {
  CompetitorFeedbackItem,
  FeedbackCompetitionOption,
} from "@/lib/judge-feedback";

export function AskFeedbackButton({
  competitions,
  requests,
}: {
  competitions: FeedbackCompetitionOption[];
  requests: CompetitorFeedbackItem[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Ask for feedback
      </Button>
      {open && (
        <AskFeedbackModal
          competitions={competitions}
          requests={requests}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
