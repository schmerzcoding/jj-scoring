"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProfileSummary } from "@/components/profile-dashboard";
import { AskFeedbackButton } from "@/components/ask-feedback-button";
import { ProfileEditModal } from "./profile-edit-modal";
import type {
  CompetitorFeedbackItem,
  FeedbackCompetitionOption,
  JudgeFeedbackScore,
} from "@/lib/judge-feedback";
import type { Profile } from "@/types/database";

export function ProfileHeader({
  userId,
  email,
  profile,
  feedbackCompetitions,
  feedbackRequests,
  feedbackScore,
}: {
  userId: string;
  email: string;
  profile: Profile;
  feedbackCompetitions: FeedbackCompetitionOption[];
  feedbackRequests: CompetitorFeedbackItem[];
  feedbackScore: JudgeFeedbackScore | null;
}) {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <>
      <ProfileSummary
        fullName={profile.full_name}
        bio={profile.bio}
        danceRole={profile.dance_role}
        age={profile.age}
        gender={profile.gender}
        countryCode={profile.country_code}
        avatarUrl={profile.avatar_url}
        action={
          <div className="flex flex-wrap gap-2">
            <AskFeedbackButton
              competitions={feedbackCompetitions}
              requests={feedbackRequests}
            />
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              Edit profile
            </Button>
            <Link href="/profile/change-password">
              <Button variant="ghost" size="sm">
                Change password
              </Button>
            </Link>
          </div>
        }
      />

      {feedbackScore && (
        <p className="mt-3 text-sm text-muted">
          Your private feedback score:{" "}
          <span className="font-medium text-foreground">
            {feedbackScore.average.toFixed(1)} / 5
          </span>{" "}
          ({feedbackScore.ratingCount} rating
          {feedbackScore.ratingCount === 1 ? "" : "s"}) — only you can see this.
        </p>
      )}

      {editOpen && (
        <ProfileEditModal
          userId={userId}
          email={email}
          profile={profile}
          onClose={() => setEditOpen(false)}
        />
      )}
    </>
  );
}
