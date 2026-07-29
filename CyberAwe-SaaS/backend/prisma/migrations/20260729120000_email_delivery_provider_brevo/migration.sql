-- Switch email delivery provider default from SMTP to Brevo
ALTER TABLE "EmailDeliveryLog" ALTER COLUMN "provider" SET DEFAULT 'brevo';
