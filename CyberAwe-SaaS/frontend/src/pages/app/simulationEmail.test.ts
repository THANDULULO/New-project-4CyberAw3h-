import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSimulationEmail, detectEmailCategory, inferSimulationSender } from "./simulationEmail.js";

// Titles/scenarios as seeded in backend/prisma/seed.ts.
const seeded = [
  ["Suspicious invoice payment request", "A user receives an invoice email that appears to come from a trusted supplier but includes urgency.", "invoice"],
  ["Unexpected MFA approval prompt", "A learner receives an MFA push notification while not signing in and must decide whether to approve, deny.", "mfa"],
  ["Unexpected shared document", "A user receives a shared-document notification for a file they were not expecting.", "sharedDocument"],
  ["Executive urgency payment request", "A message claiming to be from a senior leader demands a confidential payment or file transfer.", "executive"],
  ["Public Wi-Fi device safety check", "A learner is about to use an unpatched laptop over public Wi-Fi and must choose safer device and access.", "itSupport"],
  ["Clicked link reporting drill", "A learner clicked a suspicious link but entered no credentials and must decide whether and how to report the incident.", "securityAlert"],
  ["Fake support pop-up", "A browser warning claims the device is infected and urges the user to call a phone number.", "itSupport"],
  ["Minimum data sharing decision", "A project team requests a full export of personal records when only a small subset is needed.", "dataRequest"],
  ["Exposed shared folder response", "A manager discovers sensitive files may have been visible in a shared folder.", "sharedDocument"],
  ["Unexpected password reset alert", "A user receives a password reset email they did not request and must choose between clicking the email link.", "passwordReset"]
] as const;

const sim = (title: string, scenario: string, id = "sim-1") => ({
  id,
  title,
  topic: "Phishing",
  reason: title,
  scenario
});

describe("detectEmailCategory", () => {
  for (const [title, scenario, expected] of seeded) {
    it(`"${title}" -> ${expected}`, () => {
      assert.equal(detectEmailCategory(sim(title, scenario)), expected);
    });
  }

  it("does not treat words that merely contain 'it' as IT support (old substring bug)", () => {
    const category = detectEmailCategory(sim("Quarterly credit review", "Please submit the form with your details."));
    assert.notEqual(category, "itSupport");
  });
});

describe("buildSimulationEmail", () => {
  const now = new Date("2026-09-25T13:34:00");

  it("writes an actual email, not the exercise description", () => {
    for (const [title, scenario] of seeded) {
      const email = buildSimulationEmail(sim(title, scenario), { recipientName: "Tau Mokoena", now });
      const text = [email.subject, ...email.paragraphs, ...email.afterCta].join(" ").toLowerCase();

      assert.ok(!text.includes("a learner"), `${title}: leaks scenario wording`);
      assert.ok(!text.includes("must decide"), `${title}: leaks scenario wording`);
      assert.ok(!/\bsuspicious (invoice|link)\b/.test(email.subject.toLowerCase()), `${title}: subject gives the answer away`);
      assert.ok(email.paragraphs.length > 0);
    }
  });

  it("is deterministic for the same simulation and differs between simulations", () => {
    const a = buildSimulationEmail(sim("Suspicious invoice payment request", "supplier invoice", "id-a"), { now });
    const b = buildSimulationEmail(sim("Suspicious invoice payment request", "supplier invoice", "id-a"), { now });
    const c = buildSimulationEmail(sim("Suspicious invoice payment request", "supplier invoice", "id-b"), { now });

    assert.deepEqual(a, b);
    assert.notEqual(a.subject, c.subject);
  });

  it("addresses the learner by first name, with a neutral fallback", () => {
    const named = buildSimulationEmail(sim("Unexpected password reset alert", "password reset"), { recipientName: "Tau Mokoena", now });
    const anonymous = buildSimulationEmail(sim("Unexpected password reset alert", "password reset"), { now });

    assert.equal(named.greeting, "Hi Tau,");
    assert.equal(anonymous.greeting, "Hi there,");
  });

  it("uses the learner's real address where the email quotes it, with a placeholder otherwise", () => {
    const real = buildSimulationEmail(sim("Unexpected password reset alert", "password reset"), {
      recipientEmail: "tau@wits.ac.za",
      now
    });
    const fallback = buildSimulationEmail(sim("Unexpected password reset alert", "password reset"), { now });

    assert.ok(real.paragraphs.join(" ").includes("tau@wits.ac.za"));
    assert.equal(real.recipientEmail, "tau@wits.ac.za");
    assert.ok(fallback.paragraphs.join(" ").includes("you@institution.edu"));
  });

  it("puts the link destination on the sender's look-alike domain over https", () => {
    const email = buildSimulationEmail(sim("Unexpected MFA approval prompt", "mfa push"), { now });

    assert.ok(email.cta);
    assert.match(email.cta.hoverUrl, /^https:\/\/login\.microsoft-online-alerts\.com\//);
    assert.ok(email.cta.hoverUrl.includes(email.sender.domain));
  });

  it("gives invoice emails an attachment and executive emails no link at all", () => {
    const invoice = buildSimulationEmail(sim("Suspicious invoice payment request", "supplier invoice"), { now });
    const executive = buildSimulationEmail(sim("Executive urgency payment request", "senior leader payment"), { now });

    assert.equal(invoice.attachment?.kind, "pdf");
    assert.match(invoice.attachment?.name ?? "", /^Invoice_INV-\d+\.pdf$/);
    assert.equal(executive.cta, null);
    assert.equal(executive.attachment, null);
    assert.equal(executive.trailingNote, "Sent from my iPhone");
  });

  it("formats the received time and builds a short preview line", () => {
    const email = buildSimulationEmail(sim("Unexpected password reset alert", "password reset"), { now });

    assert.equal(email.timeLabel, "13:34");
    assert.ok(email.preview.length > 0 && email.preview.length <= 120);
    assert.ok(!email.preview.includes("**"));
  });
});

describe("inferSimulationSender", () => {
  it("returns the same sender the full email uses", () => {
    const s = sim("Suspicious invoice payment request", "supplier invoice");
    assert.deepEqual(inferSimulationSender(s), buildSimulationEmail(s).sender);
  });

  it("no longer sends an invoice scenario from IT Support", () => {
    assert.notEqual(inferSimulationSender(sim("Suspicious invoice payment request", "supplier invoice")).name, "IT Support Desk");
  });
});
