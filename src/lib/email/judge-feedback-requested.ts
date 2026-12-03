import { sendBrevoEmail, type SendEmailResult } from "@/lib/email/brevo";
import { escapeHtml } from "@/lib/email/registration-email-templates";

export async function sendJudgeFeedbackRequestedEmail({
  to,
  judgeName,
  dancerName,
  competitionName,
  replyUrl,
}: {
  to: string;
  judgeName: string;
  dancerName: string;
  competitionName: string;
  replyUrl: string;
}): Promise<SendEmailResult> {
  const greeting = judgeName.trim() || "there";
  const dancer = dancerName.trim() || "A dancer";
  const subject = `${dancer} asked for your feedback — ${competitionName}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1a1a1a; max-width: 560px;">
      <p>Hi ${escapeHtml(greeting)},</p>
      <p>
        <strong>${escapeHtml(dancer)}</strong> asked for optional written feedback
        from you after <strong>${escapeHtml(competitionName)}</strong>.
      </p>
      <p>You can reply, skip, or ignore this request — it is completely optional.</p>
      <p>
        <a href="${escapeHtml(replyUrl)}"
          style="display:inline-block;background:#8115d7;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:600;">
          Open feedback request
        </a>
      </p>
      <p style="font-size: 14px; color: #555;">Waddle Social</p>
    </div>
  `.trim();

  const text = [
    `Hi ${greeting},`,
    "",
    `${dancer} asked for optional written feedback from you after ${competitionName}.`,
    "You can reply, skip, or ignore this request.",
    "",
    `Open the request: ${replyUrl}`,
    "",
    "Waddle Social",
  ].join("\n");

  return sendBrevoEmail({ to, subject, html, text });
}
