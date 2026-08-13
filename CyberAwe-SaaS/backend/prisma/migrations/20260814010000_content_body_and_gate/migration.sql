-- Add real content fields to ContentModule (article body / video) so quizzes
-- can be preceded by actual training material instead of a one-line summary.
ALTER TABLE "ContentModule" ADD COLUMN "body" TEXT;
ALTER TABLE "ContentModule" ADD COLUMN "videoUrl" TEXT;

-- Track when a learner has viewed the content for an assignment, so the quiz
-- can be gated behind it instead of opening immediately.
ALTER TABLE "CampaignAssignment" ADD COLUMN "contentViewedAt" TIMESTAMP(3);

-- Backfill real article body text for the two platform modules most likely to
-- be shown live, since production seeding does not re-run automatically on
-- deploy (SEED_DATABASE=false). Matches prisma/seed.ts's platformModules
-- entries so a future re-seed stays consistent with this text.
UPDATE "ContentModule"
SET "body" = 'Phishing messages work by creating pressure: a deadline, a threat, or a reward that pushes you to act before you think. The message might claim your account will be suspended, a package is stuck, or a colleague urgently needs a favor. That sense of urgency is the first warning sign, not a reason to hurry.

Before clicking anything, check the sender address itself, not just the display name. A message that looks like it''s from IT Support or a manager can still come from a lookalike domain with a single character changed. Hover over any link (without clicking) to see where it actually leads — if the destination doesn''t match the text or the organisation it claims to be from, that''s a red flag.

Unexpected attachments are just as risky as links, especially file types like .zip, .exe, or macro-enabled documents you weren''t expecting. If a message asks you to log in, enter a password, or approve a payment, go directly to the official site or app yourself instead of using the link provided — legitimate organisations don''t need you to click through their email to verify your identity.

If something looks off, don''t reply to the sender and don''t forward it to coworkers to ask if it''s real. Use your organisation''s official Report Phishing button or process instead. Reporting early protects everyone else who might receive the same message, and it''s never the wrong call — when in doubt, report it.'
WHERE "isPlatform" = true AND "title" = 'CISA Recognize and Report Phishing' AND "body" IS NULL;

UPDATE "ContentModule"
SET "body" = 'Most account takeovers don''t happen because someone guessed a password character by character — they happen because a password was reused somewhere else that later got breached, or because it was short enough to crack quickly. The fix isn''t a more complicated password you have to remember; it''s a longer, unique one for every account, ideally generated and stored by a password manager so you never have to reuse or memorise them.

A password manager also protects you from a common trick: phishing sites that look identical to the real login page. A password manager won''t autofill your credentials on a lookalike domain, because it checks the exact site address — you as a human might not notice the difference, but the manager will.

Multi-factor authentication (MFA) is the second layer that matters most. Even if a password does leak, MFA means a stolen password alone isn''t enough to get in. Turn it on for email, banking, and any work account that offers it, and prefer an authenticator app or hardware key over SMS codes where you have the choice, since text messages can be intercepted more easily.

One important habit: if you ever get an MFA prompt you didn''t trigger yourself, that''s a signal someone else has your password and is trying to get in. Don''t approve it to make the notification stop — deny it, change that password immediately, and report the attempt.'
WHERE "isPlatform" = true AND "title" = 'CISA MFA and Strong Password Habits' AND "body" IS NULL;
