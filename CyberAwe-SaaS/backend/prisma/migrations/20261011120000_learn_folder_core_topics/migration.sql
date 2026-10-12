-- AlterTable
ALTER TABLE "LearnFolder" ADD COLUMN     "topicKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "LearnFolder_topicKey_key" ON "LearnFolder"("topicKey");

-- Seed the five core-topic folders. If a folder with the same name already
-- exists it is kept (and its content with it) and just gets tagged.
INSERT INTO "LearnFolder" ("id", "name", "description", "topicKey", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'Phishing Awareness', 'Spot fake emails, texts and calls, and know what to do when one arrives.', 'phishing', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Password Security', 'Strong passwords, multi-factor sign-in and keeping your accounts yours.', 'passwords', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Data Handling', 'Treat personal and sensitive information the way the law and your organisation expect.', 'data', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Incident Reporting', 'Know what counts as an incident, who to tell and how fast.', 'reporting', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Device Security', 'Keep laptops, phones and connected devices patched, locked and safe.', 'devices', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO UPDATE SET "topicKey" = EXCLUDED."topicKey";
