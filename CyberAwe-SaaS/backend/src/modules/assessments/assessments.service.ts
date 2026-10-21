import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";

const topicMap = {
  phishing: "Phishing Awareness",
  passwords: "Password Security",
  data: "Data Handling",
  reporting: "Incident Reporting",
  devices: "Device Security"
} as const;

type BaselineOption = { id: string; text: string };

type BaselineVariant = {
  prompt: string;
  options: BaselineOption[];
  explanation: string;
};

// Audience categories the baseline tailors scenarios for — all 7
// InstitutionCategory values the product supports. Every question concept
// in BASELINE_QUESTIONS has a dedicated variant for each of these, so no
// category silently falls back to the generic `default` wording anymore.
type BaselineAudience = "STUDENT" | "LECTURER" | "ADMIN_STAFF" | "IT_STAFF" | "MANAGEMENT" | "EXECUTIVE" | "EXTERNAL_AUDITOR";

type BaselineQuestionDefinition = {
  id: string;
  topic: (typeof topicMap)[keyof typeof topicMap];
  // Kept identical across every variant of a question on purpose — only the
  // scenario wording changes per audience, never which option is correct,
  // so scores stay comparable across categories and grading never has to
  // track a different answer key per variant.
  correctOptionId: string;
  default: BaselineVariant;
  variants?: Partial<Record<BaselineAudience, BaselineVariant>>;
};

const BASELINE_QUESTIONS: BaselineQuestionDefinition[] = [
  {
    id: "phishing-1",
    topic: topicMap.phishing,
    correctOptionId: "a",
    default: {
      prompt: "An email claims to be from your organisation's IT team and asks you to confirm your password by clicking a link before your account is suspended. What should you do?",
      options: [
        { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
        { id: "b", text: "Click the link and enter your password to avoid losing access" },
        { id: "c", text: "Reply asking IT to confirm the request first" },
        { id: "d", text: "Forward it to a colleague to double-check" }
      ],
      explanation: "IT and other legitimate services never ask you to confirm a password by clicking a link. Urgency combined with a password request is a classic trick used by attackers — report it instead."
    },
    variants: {
      STUDENT: {
        prompt: "An email claims to be from your university's IT helpdesk and asks you to confirm your student portal password by clicking a link before your account is suspended. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — the real helpdesk never asks for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access to your modules" },
          { id: "c", text: "Reply asking the helpdesk to confirm the request first" },
          { id: "d", text: "Forward it to a classmate to double-check" }
        ],
        explanation: "A real university helpdesk never asks you to confirm a password by clicking a link. Urgency about losing portal access combined with a password request is a classic trick — report it instead."
      },
      LECTURER: {
        prompt: "An email claims to be from your institution's IT team and asks you to confirm your staff password by clicking a link before you lose access to the grading system. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing grading access before deadlines" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to a colleague to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat against your grading-system access is designed to make you act before you think — report it instead."
      },
      ADMIN_STAFF: {
        prompt: "An email claims to be from IT and asks you to confirm your admin portal password (the system you use for student records and enrollment forms) by clicking a link before your account is suspended. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access to student records" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to a colleague in the registrar's office to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat against your access to student records and enrollment systems is designed to make you act before you think — report it instead."
      },
      IT_STAFF: {
        prompt: "An email claims to be from the security team and asks you to confirm your privileged admin credentials by clicking a link before your server access is revoked. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate security teams never ask for your credentials this way" },
          { id: "b", text: "Click the link and enter your credentials to avoid losing server access" },
          { id: "c", text: "Reply asking the security team to confirm the request first" },
          { id: "d", text: "Forward it to a colleague on the helpdesk to double-check" }
        ],
        explanation: "No legitimate team asks you to confirm privileged credentials by clicking a link. A threat against your admin or server access is a classic trick used to pressure IT staff specifically — report it instead."
      },
      MANAGEMENT: {
        prompt: "An email claims to be from IT and asks you to confirm your password for the budget approval system by clicking a link before your account is suspended. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access before approvals are due" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to another manager to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat about losing access to budget or approval systems is designed to make you act before you think — report it instead."
      },
      EXECUTIVE: {
        prompt: "An email claims to be from IT and asks you to confirm your password by clicking a link before you lose access to the board communications portal. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access before the board meeting" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to your assistant to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat against access to board communications is designed to pressure senior leaders into acting before they think — report it instead."
      },
      EXTERNAL_AUDITOR: {
        prompt: "An email claims to be from the client's IT team and asks you to confirm your temporary audit-access password by clicking a link before it's revoked. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access during the engagement" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to another member of the audit team to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat about losing your time-boxed audit access is designed to make you act before you think — report it through your engagement's agreed channel instead."
      }
    }
  },
  {
    id: "phishing-2",
    topic: topicMap.phishing,
    correctOptionId: "c",
    default: {
      prompt: "You get an invoice email from a supplier's domain that's spelled slightly differently than usual (e.g. an extra letter). What's the safest response?",
      options: [
        { id: "a", text: "Pay it since the amount looks normal" },
        { id: "b", text: "Open the attachment to check the invoice details" },
        { id: "c", text: "Verify the sender's real domain and confirm with the supplier through a known channel" },
        { id: "d", text: "Forward it straight to accounts payable for processing" }
      ],
      explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique. Always verify through a channel you already trust, not the email itself."
    },
    variants: {
      STUDENT: {
        prompt: "You get an email about a 'scholarship payment' or 'exam results' from a domain that's spelled slightly differently than your university's real one. What's the safest response?",
        options: [
          { id: "a", text: "Follow the instructions since the message looks official" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Check the real university domain and confirm through the official student portal or office" },
          { id: "d", text: "Forward it to a classmate to process on your behalf" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common trick, especially around results and payments — always verify through the official portal, not the email itself."
      },
      LECTURER: {
        prompt: "You get an email from a 'publisher' or 'conference' asking you to submit or review a paper via a link, from a domain spelled slightly differently than usual. What's the safest response?",
        options: [
          { id: "a", text: "Click through since the request looks routine for academic work" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the sender's real domain and confirm through a known contact or the publisher's official site" },
          { id: "d", text: "Forward it straight to a colleague to handle" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique that targets academics through familiar-sounding publisher and conference names — verify independently first."
      },
      ADMIN_STAFF: {
        prompt: "You get an invoice email for office supplies from a vendor's domain that's spelled slightly differently than usual (e.g. an extra letter). What's the safest response?",
        options: [
          { id: "a", text: "Pay it since the amount looks normal" },
          { id: "b", text: "Open the attachment to check the invoice details" },
          { id: "c", text: "Verify the vendor's real domain and confirm with them through a known channel before processing" },
          { id: "d", text: "Forward it straight to finance for payment" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique used against procurement and admin staff specifically. Always verify through a channel you already trust, not the email itself."
      },
      IT_STAFF: {
        prompt: "You get an email from a software vendor's domain that's spelled slightly differently than usual, asking you to install an urgent patch or grant them remote access. What's the safest response?",
        options: [
          { id: "a", text: "Install it since the message looks routine" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the vendor's real domain and confirm the request through a known contact or support channel first" },
          { id: "d", text: "Forward it straight to a colleague to install" }
        ],
        explanation: "A slightly misspelled vendor domain is a common spoofing technique, and IT staff are specifically targeted because they have the access to install software or grant remote connections. Always verify through a channel you already trust, not the email itself."
      },
      MANAGEMENT: {
        prompt: "You get an email asking you to approve a vendor contract renewal payment, from a domain that's spelled slightly differently than the vendor's real one. What's the safest response?",
        options: [
          { id: "a", text: "Approve it since the amount looks normal" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the vendor's real domain and confirm the request through a known contact before approving" },
          { id: "d", text: "Forward it straight to finance for processing" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique used to get approvals rushed through. Always verify through a channel you already trust, not the email itself."
      },
      EXECUTIVE: {
        prompt: "You get an email asking you to approve an urgent wire transfer for a strategic partnership, from a domain that's spelled slightly differently than the partner organisation's real one. What's the safest response?",
        options: [
          { id: "a", text: "Approve it since the amount looks normal" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the partner's real domain and confirm the request through a known contact before approving anything" },
          { id: "d", text: "Forward it straight to finance for processing" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique used to target executives for large transfers. Always verify independently through a trusted channel before approving."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You get an email asking you to send over working papers or confirm financial figures, from a domain that's spelled slightly differently than the client's real one. What's the safest response?",
        options: [
          { id: "a", text: "Send the information since the request looks routine" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the client's real domain and confirm the request through a known contact before sending anything" },
          { id: "d", text: "Forward it straight to a junior team member to handle" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique, and confidential audit evidence is exactly the kind of data attackers target. Always verify through a channel you already trust before sending anything."
      }
    }
  },
  {
    id: "passwords-1",
    topic: topicMap.passwords,
    correctOptionId: "d",
    default: {
      prompt: "Which password approach is the strongest practice?",
      options: [
        { id: "a", text: "One strong password reused across every account" },
        { id: "b", text: "A short password that's easy to remember" },
        { id: "c", text: "A password shared with a trusted colleague for convenience" },
        { id: "d", text: "A unique password per account plus multi-factor authentication" }
      ],
      explanation: "Unique passwords per account limit the damage of any single breach, and Multi-Factor Authentication (MFA) — where the system also sends a code to your phone — blocks most account takeover attempts even if a password leaks."
    },
    variants: {
      STUDENT: {
        prompt: "Which password approach is the strongest practice for your student accounts (portal, email, online banking)?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with a trusted friend for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA — a second code sent to your phone — blocks most account takeover attempts even if a password leaks."
      },
      LECTURER: {
        prompt: "Which password approach is the strongest practice for your staff and research accounts?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with a research assistant for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — including access to student records and research data."
      },
      ADMIN_STAFF: {
        prompt: "Which password approach is the strongest practice for your admin systems (student records, finance, HR portals)?",
        options: [
          { id: "a", text: "One strong password reused across every system" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with a colleague covering for you while you're out" },
          { id: "d", text: "A unique password per system plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per system limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — including access to student records and financial systems."
      },
      IT_STAFF: {
        prompt: "Which password approach is the strongest practice for your admin and privileged accounts?",
        options: [
          { id: "a", text: "One strong password reused across every privileged account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with another sysadmin for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA blocks most takeover attempts even if a password leaks — which matters even more for privileged accounts that can reach servers and other users' systems."
      },
      MANAGEMENT: {
        prompt: "Which password approach is the strongest practice for your management accounts (budget systems, approval workflows)?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with your team for convenience when you're unavailable" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — including access to budget approvals your team relies on you alone to authorise."
      },
      EXECUTIVE: {
        prompt: "Which password approach is the strongest practice for your executive accounts (email, board portal, financial approval systems)?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with an assistant for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — executive accounts are high-value targets precisely because of what they can approve."
      },
      EXTERNAL_AUDITOR: {
        prompt: "Which password approach is the strongest practice for the temporary access accounts issued to you for this engagement?",
        options: [
          { id: "a", text: "One strong password reused across every system you access" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with another auditor on your team for convenience" },
          { id: "d", text: "A unique password per system plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per system limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — your temporary credentials still grant access to confidential client systems and evidence."
      }
    }
  },
  {
    id: "passwords-2",
    topic: topicMap.passwords,
    correctOptionId: "a",
    default: {
      prompt: "You receive a verification prompt on your phone asking you to approve a login — but you did not try to log in anywhere. What should you do? (This type of prompt is called Multi-Factor Authentication, or MFA — it is a second security check sent to your phone when someone tries to sign into your account.)",
      options: [
        { id: "a", text: "Deny it and change your password immediately" },
        { id: "b", text: "Approve it — it's probably just a delayed login" },
        { id: "c", text: "Ignore it and continue what you were doing" },
        { id: "d", text: "Approve it once to make the notification stop" }
      ],
      explanation: "An unexpected login verification prompt usually means someone else already has your password and is trying to sign in as you. Deny it and reset your password straight away."
    },
    variants: {
      STUDENT: {
        prompt: "You get a verification prompt asking you to approve a login to your student account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your student account password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password. Deny it and reset your password straight away."
      },
      LECTURER: {
        prompt: "You get a verification prompt asking you to approve a login to your staff account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your staff account password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password and is trying to reach systems like the gradebook or student records through your account. Deny it and reset your password straight away."
      },
      ADMIN_STAFF: {
        prompt: "You receive an MFA approval prompt asking you to approve a login to the admin records system — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login verification prompt usually means someone else already has your password and is trying to reach student or financial records as you. Deny it and reset your password straight away."
      },
      IT_STAFF: {
        prompt: "You receive an MFA approval prompt asking you to approve a login to your admin/privileged account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt on a privileged account usually means someone else already has your password and is trying to reach servers or other users' systems as you. Deny it and reset your password straight away."
      },
      MANAGEMENT: {
        prompt: "You receive an MFA approval prompt asking you to approve a login to your management account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password and is trying to reach budget or approval systems as you. Deny it and reset your password straight away."
      },
      EXECUTIVE: {
        prompt: "You receive an MFA approval prompt asking you to approve a login to your executive account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password and is trying to reach board communications or financial approval systems as you. Deny it and reset your password straight away."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You receive an MFA approval prompt asking you to approve a login to your temporary audit-access account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password and could be trying to reach confidential client evidence as you. Deny it, reset your password, and notify the engagement lead straight away."
      }
    }
  },
  {
    id: "data-1",
    topic: topicMap.data,
    correctOptionId: "c",
    default: {
      prompt: "A colleague asks you to share a spreadsheet containing other people's personal details over a personal chat app. What's the right move?",
      options: [
        { id: "a", text: "Share it since they're a trusted contact" },
        { id: "b", text: "Send it but ask them to delete it after" },
        { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
        { id: "d", text: "Compress it into a password-protected file and send it anyway" }
      ],
      explanation: "Personal data should only move through approved, monitored institutional channels with access limited to people who genuinely need it — not personal chat apps, regardless of trust."
    },
    variants: {
      STUDENT: {
        prompt: "A classmate asks you to share a spreadsheet containing other students' personal details (like ID numbers or contact info) over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted classmate" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Other students' personal data should only move through approved, monitored institutional tools — not a personal chat app, regardless of how well you know your classmate."
      },
      LECTURER: {
        prompt: "A colleague asks you to share a spreadsheet containing students' personal details (marks, ID numbers) over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Student records carry real data-protection obligations. They should only move through approved, monitored institutional channels with access limited to who genuinely needs it — never a personal chat app."
      },
      ADMIN_STAFF: {
        prompt: "A colleague asks you to share a spreadsheet of student enrollment records or staff personal details over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Enrollment and personal records should only move through approved, monitored institutional channels with access limited to people who genuinely need it — not personal chat apps, regardless of trust."
      },
      IT_STAFF: {
        prompt: "A colleague asks you to share a spreadsheet of user accounts and access permissions over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "A list of accounts and permissions is exactly the kind of data attackers want — it should only move through approved, monitored institutional tools, not a personal chat app, regardless of trust."
      },
      MANAGEMENT: {
        prompt: "A colleague asks you to share a spreadsheet containing staff performance reviews or salary details over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Performance and salary data should only move through approved, monitored institutional channels with access limited to people who genuinely need it — not personal chat apps, regardless of trust."
      },
      EXECUTIVE: {
        prompt: "A colleague asks you to share a spreadsheet containing details of an unannounced partnership or merger over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Confidential strategic information carries real reputational and legal exposure if it leaks. It should only move through approved, monitored institutional channels with access limited to who genuinely needs it — not personal chat apps."
      },
      EXTERNAL_AUDITOR: {
        prompt: "A colleague on the engagement asks you to share a spreadsheet of client financial data or working papers over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Client data and working papers are covered by your engagement's confidentiality and NDA obligations. They should only move through approved, monitored tools with access limited to who genuinely needs it — never a personal chat app."
      }
    }
  },
  {
    id: "data-2",
    topic: topicMap.data,
    correctOptionId: "d",
    default: {
      prompt: "You finish a project and no longer need a file containing sensitive data. What should you do with it?",
      options: [
        { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
        { id: "b", text: "Email it to your personal account as a backup" },
        { id: "c", text: "Move it to a public shared drive so others can find it" },
        { id: "d", text: "Delete or archive it following your institution's data retention policy" }
      ],
      explanation: "Data you no longer need should be retired according to policy — keeping it around indefinitely, or moving it somewhere less controlled, increases exposure with no benefit."
    },
    variants: {
      STUDENT: {
        prompt: "You finish a group project and no longer need a file containing other students' contact details. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so the whole class can find it" },
          { id: "d", text: "Delete it, following your institution's guidance on handling classmates' data" }
        ],
        explanation: "Other people's contact details should be retired once you no longer need them — keeping them around, or making them more widely accessible, increases exposure for no benefit."
      },
      LECTURER: {
        prompt: "You finish grading and no longer need a spreadsheet containing students' marks and ID numbers. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "Marks and ID numbers are exactly the kind of record institutional retention policy exists for — retire it properly rather than letting it sit somewhere less controlled indefinitely."
      },
      ADMIN_STAFF: {
        prompt: "You finish processing a batch of enrollment forms and no longer need a file containing applicants' personal details. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "Data you no longer need should be retired according to policy — keeping applicant records around indefinitely, or moving them somewhere less controlled, increases exposure with no benefit."
      },
      IT_STAFF: {
        prompt: "You finish a migration project and no longer need an export containing user credentials or system configuration. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "A credential or config export left sitting around is a standing risk — retire it according to policy rather than leaving it somewhere less controlled indefinitely."
      },
      MANAGEMENT: {
        prompt: "You finish a budget cycle and no longer need a file containing salary or performance data. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "Salary and performance data you no longer need should be retired according to policy — keeping it around, or making it more widely accessible, increases exposure with no benefit."
      },
      EXECUTIVE: {
        prompt: "A partnership deal closes and you no longer need the file containing confidential deal terms. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "Confidential deal terms you no longer need should be retired according to policy — leaving them around, or somewhere less controlled, creates ongoing reputational and legal exposure for no benefit."
      },
      EXTERNAL_AUDITOR: {
        prompt: "Your engagement ends and you no longer need copies of the client's working papers and evidence. What should you do with them?",
        options: [
          { id: "a", text: "Leave them on your laptop in case a similar engagement needs them later" },
          { id: "b", text: "Email them to your personal account as a backup" },
          { id: "c", text: "Move them to a public shared drive so the next audit team can find them" },
          { id: "d", text: "Delete or return them following your engagement's data handling and retention terms" }
        ],
        explanation: "Client evidence should be retired or returned exactly as the engagement terms require once it ends — access that should have been time-boxed shouldn't quietly outlive the engagement."
      }
    }
  },
  {
    id: "reporting-1",
    topic: topicMap.reporting,
    correctOptionId: "a",
    default: {
      prompt: "You accidentally clicked a suspicious link before realizing it might be a phishing attempt. What should you do first?",
      options: [
        { id: "a", text: "Report it immediately through the approved security channel" },
        { id: "b", text: "Say nothing and hope it was harmless" },
        { id: "c", text: "Delete the email and move on" },
        { id: "d", text: "Wait to see if anything bad happens before reporting" }
      ],
      explanation: "Reporting immediately gives security teams the best chance to contain any damage. Delays and silence are what let small incidents turn into bigger ones."
    },
    variants: {
      STUDENT: {
        prompt: "You accidentally clicked a suspicious link in your student email before realizing it might be a phishing attempt. What should you do first?",
        options: [
          { id: "a", text: "Report it immediately through the university's approved reporting channel" },
          { id: "b", text: "Say nothing and hope it was harmless" },
          { id: "c", text: "Delete the email and move on" },
          { id: "d", text: "Wait to see if anything bad happens before reporting" }
        ],
        explanation: "Reporting immediately gives IT the best chance to contain any damage to your account or the wider student network. Delays and silence let small incidents turn into bigger ones."
      },
      LECTURER: {
        prompt: "You accidentally clicked a suspicious link in your staff email before realizing it might be a phishing attempt. What should you do first?",
        options: [
          { id: "a", text: "Report it immediately through the approved security channel" },
          { id: "b", text: "Say nothing and hope it was harmless" },
          { id: "c", text: "Delete the email and move on" },
          { id: "d", text: "Wait to see if anything bad happens before reporting" }
        ],
        explanation: "Reporting immediately gives security teams the best chance to contain any damage — including to systems holding student records that a staff account can reach. Delays let small incidents turn into bigger ones."
      }
    }
  },
  {
    id: "reporting-2",
    topic: topicMap.reporting,
    correctOptionId: "d",
    default: {
      prompt: "Why does reporting a suspected phishing email matter even if you didn't click anything?",
      options: [
        { id: "a", text: "It doesn't matter if you didn't interact with it" },
        { id: "b", text: "Only IT staff need to report suspicious emails" },
        { id: "c", text: "Reporting is only useful after an account has already been compromised" },
        { id: "d", text: "It helps security teams block the sender and warn others who may have received the same email" }
      ],
      explanation: "A single reported email can help block a sender or domain for an entire organization before someone else falls for the same message."
    },
    variants: {
      ADMIN_STAFF: {
        prompt: "Why does reporting a suspected phishing email targeting the admin office matter even if you didn't click anything?",
        options: [
          { id: "a", text: "It doesn't matter if you didn't interact with it" },
          { id: "b", text: "Only IT staff need to report suspicious emails" },
          { id: "c", text: "Reporting is only useful after an account has already been compromised" },
          { id: "d", text: "It helps security teams block the sender and warn other admin staff who may have received the same email" }
        ],
        explanation: "A single reported email can help block a sender or domain across the whole admin office before someone else falls for the same message."
      },
      IT_STAFF: {
        prompt: "Why does reporting a suspected phishing email matter even if you, as IT staff, didn't click anything?",
        options: [
          { id: "a", text: "It doesn't matter if you didn't interact with it" },
          { id: "b", text: "Only the security team needs to report suspicious emails" },
          { id: "c", text: "Reporting is only useful after an account has already been compromised" },
          { id: "d", text: "It helps the security team block the sender and warn others across the organisation who may have received the same email" }
        ],
        explanation: "A single reported email can help block a sender or domain for the entire organisation before someone else falls for the same message — and as IT staff, your report often carries useful technical detail."
      },
      MANAGEMENT: {
        prompt: "Why does reporting a suspected phishing email matter even if you didn't click anything?",
        options: [
          { id: "a", text: "It doesn't matter if you didn't interact with it" },
          { id: "b", text: "Only IT staff need to report suspicious emails" },
          { id: "c", text: "Reporting is only useful after an account has already been compromised" },
          { id: "d", text: "It helps security teams block the sender and warn your team and others who may have received the same email" }
        ],
        explanation: "A single reported email can help block a sender or domain for an entire organisation, including your own team, before someone else falls for the same message."
      },
      EXECUTIVE: {
        prompt: "Why does reporting a suspected phishing email matter even if you, as a senior leader, didn't click anything?",
        options: [
          { id: "a", text: "It doesn't matter if you didn't interact with it" },
          { id: "b", text: "Only IT staff need to report suspicious emails" },
          { id: "c", text: "Reporting is only useful after an account has already been compromised" },
          { id: "d", text: "It helps security teams block the sender and warn others across the organisation who may have received the same email" }
        ],
        explanation: "A single reported email can help block a sender or domain for the entire organisation before someone else falls for the same message — executives are often targeted first precisely because of what their approval can unlock."
      },
      EXTERNAL_AUDITOR: {
        prompt: "Why does reporting a suspected phishing email matter even if you, as an external auditor, didn't click anything?",
        options: [
          { id: "a", text: "It doesn't matter if you didn't interact with it" },
          { id: "b", text: "Only the client's IT staff need to report suspicious emails" },
          { id: "c", text: "Reporting is only useful after an account has already been compromised" },
          { id: "d", text: "It helps the client's security team block the sender and warn others who may have received the same email" }
        ],
        explanation: "A single reported email can help the client's security team block a sender or domain before someone else falls for the same message — reporting promptly is also part of the trust your access agreement depends on."
      }
    }
  },
  {
    id: "devices-1",
    topic: topicMap.devices,
    correctOptionId: "d",
    default: {
      prompt: "Your laptop keeps prompting you to install a security update. What's the best practice?",
      options: [
        { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
        { id: "b", text: "Only install updates once a year" },
        { id: "c", text: "Disable update notifications entirely" },
        { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
      ],
      explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target. Delaying them leaves an open door."
    },
    variants: {
      ADMIN_STAFF: {
        prompt: "Your work computer in the admin office keeps prompting you to install a security update. What's the best practice?",
        options: [
          { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
          { id: "b", text: "Only install updates once a year" },
          { id: "c", text: "Disable update notifications entirely" },
          { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
        ],
        explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target — a computer handling student or financial records is exactly the kind that shouldn't be left exposed."
      },
      IT_STAFF: {
        prompt: "A server you manage keeps flagging a pending security patch. What's the best practice?",
        options: [
          { id: "a", text: "Postpone it indefinitely since patches can be disruptive" },
          { id: "b", text: "Only apply patches once a year" },
          { id: "c", text: "Disable patch notifications entirely" },
          { id: "d", text: "Apply it promptly through your change process — security patches close known vulnerabilities" }
        ],
        explanation: "Security patches exist specifically to close known vulnerabilities that attackers actively target. As IT staff, delaying patches on servers you manage leaves an open door for everyone relying on them."
      },
      MANAGEMENT: {
        prompt: "Your laptop keeps prompting you to install a security update. What's the best practice?",
        options: [
          { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
          { id: "b", text: "Only install updates once a year" },
          { id: "c", text: "Disable update notifications entirely" },
          { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
        ],
        explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target. Delaying them leaves an open door, including to the budget and approval systems you access."
      },
      EXECUTIVE: {
        prompt: "Your laptop keeps prompting you to install a security update before an important board meeting. What's the best practice?",
        options: [
          { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
          { id: "b", text: "Only install updates once a year" },
          { id: "c", text: "Disable update notifications entirely" },
          { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
        ],
        explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target. Delaying them leaves an open door on a device that reaches board communications and financial approvals."
      },
      EXTERNAL_AUDITOR: {
        prompt: "Your laptop keeps prompting you to install a security update while you're working on-site for an audit engagement. What's the best practice?",
        options: [
          { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
          { id: "b", text: "Only install updates once a year" },
          { id: "c", text: "Disable update notifications entirely" },
          { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
        ],
        explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target. A device carrying client evidence and connected to client systems shouldn't be left exposed."
      }
    }
  },
  {
    id: "devices-2",
    topic: topicMap.devices,
    correctOptionId: "b",
    default: {
      prompt: "You need to use public Wi-Fi at a cafe to access institutional systems. What's the safest approach?",
      options: [
        { id: "a", text: "Connect directly and log in as normal" },
        { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
        { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
        { id: "d", text: "Share the same login across multiple public networks for convenience" }
      ],
      explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A Virtual Private Network (VPN) encrypts your connection so your data stays private — always connect through one before accessing work or institution systems on public Wi-Fi."
    },
    variants: {
      STUDENT: {
        prompt: "You need to use public Wi-Fi at a cafe to access the student portal. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before logging in" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your activity to anyone else on the same network. A VPN encrypts your connection so your portal login stays private."
      },
      LECTURER: {
        prompt: "You need to use public Wi-Fi at a conference to access the grading system or student records. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your activity to anyone else on the same network. A VPN encrypts your connection — always use one before reaching student records or grading systems on public Wi-Fi."
      },
      ADMIN_STAFF: {
        prompt: "You need to use public Wi-Fi at a cafe to access the admin records system. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A VPN encrypts your connection so student and financial records stay private — always connect through one first."
      },
      IT_STAFF: {
        prompt: "You need to use public Wi-Fi at a conference to remotely access a server or admin console. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A VPN encrypts your connection — privileged server and admin access should never go over public Wi-Fi without one."
      },
      MANAGEMENT: {
        prompt: "You need to use public Wi-Fi at an airport to approve a budget request remotely. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A VPN encrypts your connection so budget and approval systems stay private — always connect through one first."
      },
      EXECUTIVE: {
        prompt: "You need to use public Wi-Fi at a conference to approve a wire transfer or review board materials. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A VPN encrypts your connection — financial approvals and board materials should never go over public Wi-Fi without one."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You need to use public Wi-Fi at a hotel to access the client's systems during an engagement. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A VPN encrypts your connection — client systems and evidence should never be accessed over public Wi-Fi without one."
      }
    }
  },

  // ── Second concept per topic — see resolveBaselineQuestions: two are
  // drawn per topic, per user, from that topic's now 4-deep pool, so
  // people in the same category no longer all see the identical set.
  {
    id: "phishing-3",
    topic: topicMap.phishing,
    correctOptionId: "a",
    default: {
      prompt: "You get a message saying you've won a prize or gift card — just click the link and claim it before it expires. What's the safest response?",
      options: [
        { id: "a", text: "Don't click — treat an unsolicited 'you've won' message as a scam and report it" },
        { id: "b", text: "Click through quickly before the offer expires" },
        { id: "c", text: "Forward it to a few colleagues in case it's real" },
        { id: "d", text: "Click the link but avoid entering any personal details" }
      ],
      explanation: "A prize you never entered for, with pressure to act before it 'expires,' is a classic lure — even just clicking can expose you to malicious pages. Treat it as a scam and report it."
    },
    variants: {
      STUDENT: {
        prompt: "You get a message saying you've won a free laptop or extra data bundle — just click the link and claim it before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'you've won' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few classmates in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "A prize you never entered for, with pressure to act before it 'expires,' is a classic student-targeted lure — treat it as a scam and report it rather than clicking through."
      },
      LECTURER: {
        prompt: "You get a message saying you've been selected for a paid webinar or honorarium — just click the link to claim payment before the deadline. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited payment claim as a scam and report it" },
          { id: "b", text: "Click through quickly before the deadline passes" },
          { id: "c", text: "Forward it to a colleague in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "An unexpected payment or honorarium claim with a tight deadline is designed to make you act before you verify — treat it as a scam and report it."
      },
      ADMIN_STAFF: {
        prompt: "You get a message saying your institution owes you a 'refund' or 'reimbursement' — just click the link and claim it before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'refund' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few colleagues in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "An unexpected refund or reimbursement claim, with pressure to act before it 'expires,' is a classic lure aimed at admin and finance staff — treat it as a scam and report it."
      },
      IT_STAFF: {
        prompt: "You get a message saying you've won free software licenses or cloud credits — just click the link and claim it before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'you've won' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few colleagues in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "A prize you never entered for, with pressure to act before it 'expires,' is a classic lure — even just clicking can expose a technical account to malicious pages. Treat it as a scam and report it."
      },
      MANAGEMENT: {
        prompt: "You get a message saying your department has been awarded a bonus budget allocation — just click the link and claim it before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'bonus allocation' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few colleagues in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "An unexpected budget windfall, with pressure to act before it 'expires,' is a classic lure aimed at people who can approve things — treat it as a scam and report it."
      },
      EXECUTIVE: {
        prompt: "You get a message saying you've been selected for an exclusive investment or partnership opportunity — just click the link and respond before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'exclusive opportunity' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few colleagues in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "An unsolicited 'exclusive opportunity' with pressure to act before it 'expires' is a classic lure targeted at executives — treat it as a scam and report it rather than engaging."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You get a message saying you've been selected for a paid speaking engagement or referral bonus — just click the link and claim it before it expires. What's the safest response?",
        options: [
          { id: "a", text: "Don't click — treat an unsolicited 'you've won' message as a scam and report it" },
          { id: "b", text: "Click through quickly before the offer expires" },
          { id: "c", text: "Forward it to a few colleagues in case it's real" },
          { id: "d", text: "Click the link but avoid entering any personal details" }
        ],
        explanation: "A reward you never entered for, with pressure to act before it 'expires,' is a classic lure — treat it as a scam and report it through your firm's channel instead of clicking through."
      }
    }
  },
  {
    id: "phishing-4",
    topic: topicMap.phishing,
    correctOptionId: "c",
    default: {
      prompt: "An email appears to come from your manager, references a real recent meeting, and urgently asks you to buy gift cards and send the codes. What's the tell that this is likely fake, and what should you do?",
      options: [
        { id: "a", text: "It can't be fake — it references a real meeting, so comply quickly" },
        { id: "b", text: "Reply asking for more details before buying anything" },
        { id: "c", text: "Verify the request directly with your manager through a separate, known channel before doing anything" },
        { id: "d", text: "Buy one gift card as a compromise while you check" }
      ],
      explanation: "Referencing a real, findable detail (a meeting, a project name) is exactly what makes targeted spear-phishing convincing — it doesn't make the request legitimate. Gift-card payment requests always need independent verification."
    },
    variants: {
      STUDENT: {
        prompt: "An email appears to come from a lecturer, references a real recent class, and urgently asks you to pay an 'admin fee' through a link to avoid losing your module registration. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real class, so pay quickly" },
          { id: "b", text: "Reply asking for more details before paying" },
          { id: "c", text: "Verify the request directly with the lecturer or the registrar through a known channel before paying anything" },
          { id: "d", text: "Pay a smaller amount as a compromise while you check" }
        ],
        explanation: "Referencing a real class is exactly what makes this convincing — it doesn't make the payment request legitimate. Fee requests always need independent verification through the registrar or a known contact, never the email itself."
      },
      LECTURER: {
        prompt: "An email appears to come from the Dean, references a real recent meeting, and urgently asks you to approve an unusual payment via a link. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real meeting, so approve it quickly" },
          { id: "b", text: "Reply asking for more details before approving" },
          { id: "c", text: "Verify the request directly with the Dean through a separate, known channel before approving anything" },
          { id: "d", text: "Approve a partial amount as a compromise while you check" }
        ],
        explanation: "Referencing a real meeting is exactly what makes targeted spear-phishing convincing — it doesn't make the request legitimate. Unusual payment approvals always need independent, out-of-band verification."
      },
      ADMIN_STAFF: {
        prompt: "An email appears to come from your supervisor, references a real recent meeting, and urgently asks you to buy gift cards and send the codes. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real meeting, so comply quickly" },
          { id: "b", text: "Reply asking for more details before buying anything" },
          { id: "c", text: "Verify the request directly with your supervisor through a separate, known channel before doing anything" },
          { id: "d", text: "Buy one gift card as a compromise while you check" }
        ],
        explanation: "Referencing a real, findable detail (a meeting, a name) is exactly what makes targeted spear-phishing convincing — it doesn't make the request legitimate. Gift-card requests always need independent verification."
      },
      IT_STAFF: {
        prompt: "An email appears to come from your manager, references a real recent incident ticket, and urgently asks you to grant a vendor remote access to a server. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real ticket, so grant access quickly" },
          { id: "b", text: "Reply asking for more details before granting access" },
          { id: "c", text: "Verify the request directly with your manager through a separate, known channel before doing anything" },
          { id: "d", text: "Grant limited access as a compromise while you check" }
        ],
        explanation: "Referencing a real ticket or incident is exactly what makes targeted spear-phishing convincing — it doesn't make the access request legitimate. Remote-access requests always need independent, out-of-band verification."
      },
      MANAGEMENT: {
        prompt: "An email appears to come from a senior executive, references a real recent meeting, and urgently asks you to approve an unusual vendor payment. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real meeting, so approve it quickly" },
          { id: "b", text: "Reply asking for more details before approving" },
          { id: "c", text: "Verify the request directly with the executive through a separate, known channel before approving anything" },
          { id: "d", text: "Approve a partial amount as a compromise while you check" }
        ],
        explanation: "Referencing a real meeting is exactly what makes targeted spear-phishing convincing — it doesn't make the request legitimate. Unusual payment approvals always need independent, out-of-band verification."
      },
      EXECUTIVE: {
        prompt: "An email appears to come from a board member, references a real recent board discussion, and urgently asks you to approve a confidential wire transfer. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real discussion, so approve it quickly" },
          { id: "b", text: "Reply asking for more details before approving" },
          { id: "c", text: "Verify the request directly with the board member through a separate, known channel before approving anything" },
          { id: "d", text: "Approve a partial amount as a compromise while you check" }
        ],
        explanation: "Referencing a real board discussion is exactly what makes targeted spear-phishing convincing against executives — it doesn't make the transfer legitimate. Wire transfers always need independent, out-of-band verification."
      },
      EXTERNAL_AUDITOR: {
        prompt: "An email appears to come from the client's finance lead, references a real recent meeting, and urgently asks you to send a copy of sensitive working papers. What should you do?",
        options: [
          { id: "a", text: "It can't be fake — it references a real meeting, so send it quickly" },
          { id: "b", text: "Reply asking for more details before sending anything" },
          { id: "c", text: "Verify the request directly with the finance lead through a separate, known channel before sending anything" },
          { id: "d", text: "Send a partial set of papers as a compromise while you check" }
        ],
        explanation: "Referencing a real meeting is exactly what makes targeted spear-phishing convincing — it doesn't make the request legitimate. Requests for confidential evidence always need independent, out-of-band verification."
      }
    }
  },
  {
    id: "passwords-3",
    topic: topicMap.passwords,
    correctOptionId: "b",
    default: {
      prompt: "You reuse your work password on a personal shopping site, and that shopping site is later breached. What's the real risk?",
      options: [
        { id: "a", text: "None — the breach only affects the shopping site" },
        { id: "b", text: "Attackers can try that same leaked password against your work account" },
        { id: "c", text: "Risk only exists if you used your work email to sign up too" },
        { id: "d", text: "Risk only matters if the shopping site loses payment card details" }
      ],
      explanation: "Password reuse means one breach anywhere can compromise every account sharing that password — this is called credential stuffing, and it's one of the most common ways work accounts get taken over."
    },
    variants: {
      STUDENT: {
        prompt: "You reuse your student email password on a personal gaming or shopping site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your student account" },
          { id: "c", text: "Risk only exists if you used your student email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password, including your student email and portal — always use a unique password per account."
      },
      LECTURER: {
        prompt: "You reuse your staff email password on a personal site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your staff account, including grading and student-record systems" },
          { id: "c", text: "Risk only exists if you used your staff email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password — including staff systems holding student records. Always use a unique password per account."
      },
      ADMIN_STAFF: {
        prompt: "You reuse your admin office password on a personal shopping site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects the shopping site" },
          { id: "b", text: "Attackers can try that same leaked password against your admin office account" },
          { id: "c", text: "Risk only exists if you used your work email to sign up too" },
          { id: "d", text: "Risk only matters if the shopping site loses payment card details" }
        ],
        explanation: "Password reuse means one breach anywhere can compromise every account sharing that password — including the admin systems holding student and financial records."
      },
      IT_STAFF: {
        prompt: "You reuse your admin credentials password on a personal site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your privileged admin account" },
          { id: "c", text: "Risk only exists if you used your work email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password — for IT staff, that can mean privileged access to servers and every account they manage."
      },
      MANAGEMENT: {
        prompt: "You reuse your work password on a personal site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your management account" },
          { id: "c", text: "Risk only exists if you used your work email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password, including systems where you approve budgets and oversee your team."
      },
      EXECUTIVE: {
        prompt: "You reuse your executive email password on a personal site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your executive account, including financial approval and board systems" },
          { id: "c", text: "Risk only exists if you used your work email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password — executives are high-value targets precisely because of what their account can approve."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You reuse your work password on a personal site, and that site is later breached. What's the real risk?",
        options: [
          { id: "a", text: "None — the breach only affects that site" },
          { id: "b", text: "Attackers can try that same leaked password against your temporary client-access account" },
          { id: "c", text: "Risk only exists if you used your work email to sign up too" },
          { id: "d", text: "Risk only matters if the site loses payment details" }
        ],
        explanation: "Password reuse means a breach anywhere can compromise every account sharing that password — including temporary access that still reaches confidential client systems and evidence."
      }
    }
  },
  {
    id: "passwords-4",
    topic: topicMap.passwords,
    correctOptionId: "d",
    default: {
      prompt: "What's the safest way to keep track of your passwords?",
      options: [
        { id: "a", text: "A sticky note on your monitor" },
        { id: "b", text: "A plain text file on your desktop" },
        { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
        { id: "d", text: "An approved password manager" }
      ],
      explanation: "A password manager stores unique, strong passwords securely and is built to resist exactly the kind of casual or opportunistic access that sticky notes and plain text files don't protect against."
    },
    variants: {
      STUDENT: {
        prompt: "What's the safest way to keep track of your student portal and other account passwords?",
        options: [
          { id: "a", text: "A notes app on your phone with no lock screen" },
          { id: "b", text: "A plain text file on a shared library computer" },
          { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a notes app on an unlocked phone or a shared computer is exactly what it's meant to protect against."
      },
      LECTURER: {
        prompt: "What's the safest way to keep track of your staff and admin system passwords?",
        options: [
          { id: "a", text: "A sticky note on your office monitor" },
          { id: "b", text: "A plain text file on a shared department computer" },
          { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a sticky note or a plain text file on a shared department machine is exactly the exposure it's meant to prevent."
      },
      ADMIN_STAFF: {
        prompt: "What's the safest way to keep track of your admin system passwords?",
        options: [
          { id: "a", text: "A sticky note on your office monitor" },
          { id: "b", text: "A plain text file on a shared office computer" },
          { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a sticky note or plain text file on a shared office machine is exactly the exposure it's meant to prevent."
      },
      IT_STAFF: {
        prompt: "What's the safest way to keep track of your privileged/admin account passwords?",
        options: [
          { id: "a", text: "A spreadsheet on a shared network drive" },
          { id: "b", text: "A plain text file on your desktop" },
          { id: "c", text: "The same password across every privileged account, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager (ideally with privileged access management for admin accounts)" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a shared spreadsheet or plain text file is exactly what it's meant to protect against, and the stakes are higher on privileged accounts."
      },
      MANAGEMENT: {
        prompt: "What's the safest way to keep track of your management and approval-system passwords?",
        options: [
          { id: "a", text: "A sticky note in your desk drawer" },
          { id: "b", text: "A plain text file on your desktop" },
          { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a sticky note or plain text file is exactly the exposure it's meant to prevent."
      },
      EXECUTIVE: {
        prompt: "What's the safest way to keep track of your executive account passwords?",
        options: [
          { id: "a", text: "Asking your assistant to remember them for you" },
          { id: "b", text: "A plain text file on your laptop" },
          { id: "c", text: "The same password everywhere, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — informally sharing or writing down executive credentials is exactly the exposure it's meant to prevent."
      },
      EXTERNAL_AUDITOR: {
        prompt: "What's the safest way to keep track of the temporary passwords issued to you for this engagement?",
        options: [
          { id: "a", text: "A sticky note in your laptop bag" },
          { id: "b", text: "A plain text file on your desktop" },
          { id: "c", text: "The same password across every client system, so there's nothing to keep track of" },
          { id: "d", text: "An approved password manager" }
        ],
        explanation: "A password manager stores unique, strong passwords securely — a sticky note or plain text file is exactly what it's meant to protect against, including for short-term engagement credentials."
      }
    }
  },
  {
    id: "data-3",
    topic: topicMap.data,
    correctOptionId: "c",
    default: {
      prompt: "You want a quick summary of a confidential document, so you paste its contents into a free public AI chatbot. What's the concern?",
      options: [
        { id: "a", text: "None — it's just for a summary, not for sharing" },
        { id: "b", text: "It's fine as long as you don't mention names" },
        { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending the data outside your organisation" },
        { id: "d", text: "It's only a problem if the document is marked 'confidential' in the file name" }
      ],
      explanation: "Public AI tools aren't approved, monitored institutional systems — pasting confidential content into one is effectively sending that data outside your organisation's control."
    },
    variants: {
      STUDENT: {
        prompt: "A friend's leaked exam paper or personal details end up in a group chat, and someone suggests pasting it into a public AI tool to 'summarize it.' What's the concern?",
        options: [
          { id: "a", text: "None — it's just for a summary" },
          { id: "b", text: "It's fine as long as you don't mention names" },
          { id: "c", text: "Pasting someone else's leaked personal data into a public tool spreads it further and is a real privacy issue" },
          { id: "d", text: "It's only a problem if you post the AI's response publicly" }
        ],
        explanation: "Pasting someone else's leaked personal data into a public tool is another exposure on top of the original leak — the right move is not to spread it further, and to report the leak."
      },
      LECTURER: {
        prompt: "You want to save time writing feedback, so you paste a batch of students' grades and comments into a public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for drafting feedback" },
          { id: "b", text: "It's fine as long as you remove student names first" },
          { id: "c", text: "Pasted student records may be stored or used by the tool — treat it like sending student data outside the institution" },
          { id: "d", text: "It's only a problem if the tool is a paid version" }
        ],
        explanation: "Student marks and comments are personal data with real protection obligations. A public AI tool isn't an approved institutional system — pasting records into it is effectively sending that data outside your institution's control."
      },
      ADMIN_STAFF: {
        prompt: "You want a quick summary of a batch of enrollment forms, so you paste their contents into a free public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for a summary, not for sharing" },
          { id: "b", text: "It's fine as long as you don't mention names" },
          { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending applicants' data outside your institution" },
          { id: "d", text: "It's only a problem if the document is marked 'confidential' in the file name" }
        ],
        explanation: "Public AI tools aren't approved, monitored institutional systems — pasting applicants' personal details into one is effectively sending that data outside your institution's control."
      },
      IT_STAFF: {
        prompt: "You want help troubleshooting, so you paste a config file containing credentials or internal network details into a free public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for troubleshooting" },
          { id: "b", text: "It's fine as long as you don't mention the hostname" },
          { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending credentials and network details outside your organisation" },
          { id: "d", text: "It's only a problem if the file is marked 'confidential'" }
        ],
        explanation: "Public AI tools aren't approved, monitored institutional systems — pasting credentials or network details into one is effectively handing that data to a third party outside your organisation's control."
      },
      MANAGEMENT: {
        prompt: "You want a quick summary of a confidential budget proposal, so you paste its contents into a free public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for a summary, not for sharing" },
          { id: "b", text: "It's fine as long as you don't mention names" },
          { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending the budget data outside your organisation" },
          { id: "d", text: "It's only a problem if the document is marked 'confidential' in the file name" }
        ],
        explanation: "Public AI tools aren't approved, monitored institutional systems — pasting confidential budget or team data into one is effectively sending that data outside your organisation's control."
      },
      EXECUTIVE: {
        prompt: "You want help drafting talking points, so you paste details of an unannounced partnership into a free public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for drafting, not for sharing" },
          { id: "b", text: "It's fine as long as you don't mention the partner's name" },
          { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending confidential deal details outside your organisation" },
          { id: "d", text: "It's only a problem if the document is marked 'confidential' in the file name" }
        ],
        explanation: "Public AI tools aren't approved, monitored institutional systems — pasting undisclosed deal or partnership details into one risks a leak with real reputational and legal consequences."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You want a quick summary of client financial data, so you paste it into a free public AI chatbot. What's the concern?",
        options: [
          { id: "a", text: "None — it's just for a summary, not for sharing" },
          { id: "b", text: "It's fine as long as you don't mention the client's name" },
          { id: "c", text: "Pasted content may be stored or used by the tool — treat it like sending client data outside the confidentiality terms of your engagement" },
          { id: "d", text: "It's only a problem if the document is marked 'confidential' in the file name" }
        ],
        explanation: "Public AI tools aren't approved, monitored systems — pasting client financial data into one breaches the confidentiality and NDA obligations your engagement depends on."
      }
    }
  },
  {
    id: "data-4",
    topic: topicMap.data,
    correctOptionId: "d",
    default: {
      prompt: "You need to step away briefly while your laptop, containing sensitive files, is open at a public cafe table. What's the safest move?",
      options: [
        { id: "a", text: "Leave it — you'll only be gone a minute" },
        { id: "b", text: "Ask a stranger nearby to keep an eye on it" },
        { id: "c", text: "Just close the laptop lid without locking it" },
        { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
      ],
      explanation: "An unattended, unlocked device in public is an easy target for theft or quick tampering — closing the lid isn't the same as locking it. Take it with you or lock it properly, every time."
    },
    variants: {
      STUDENT: {
        prompt: "You need to step away briefly while your laptop, logged into your student portal, is open on a library table. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask a stranger nearby to keep an eye on it" },
          { id: "c", text: "Just close the laptop lid without locking it" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
        ],
        explanation: "An unattended, unlocked device logged into your portal is an easy target — closing the lid isn't the same as locking the screen. Take it with you or lock it, every time."
      },
      LECTURER: {
        prompt: "You need to step away briefly while your laptop, with the class gradebook open, is on the lectern in an empty lecture hall. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask a student nearby to keep an eye on it" },
          { id: "c", text: "Just close the laptop lid without locking it" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
        ],
        explanation: "An unattended, unlocked device with the gradebook open exposes every student's marks — closing the lid isn't the same as locking the screen. Take it with you or lock it, every time."
      },
      ADMIN_STAFF: {
        prompt: "You need to step away briefly while your computer, logged into the student records system, is open at your front-office desk. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask a visitor nearby to keep an eye on it" },
          { id: "c", text: "Just close the browser tab without locking the screen" },
          { id: "d", text: "Lock the screen and step away, or don't leave it logged in and unattended at all" }
        ],
        explanation: "An unattended, unlocked computer logged into student records is an easy target, especially at a front desk visitors can reach — closing a tab isn't the same as locking the screen."
      },
      IT_STAFF: {
        prompt: "You need to step away briefly while your laptop, with an active privileged admin session, is open at a shared desk. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask a nearby colleague to keep an eye on it" },
          { id: "c", text: "Just close the terminal window without locking the screen" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave an active privileged session unattended at all" }
        ],
        explanation: "An unattended, unlocked device with an active privileged session is an especially high-value target — closing a window isn't the same as locking the screen. Lock it or take it, every time."
      },
      MANAGEMENT: {
        prompt: "You need to step away briefly while your laptop, open to a budget approval dashboard, is on a table in a shared meeting room. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask a colleague nearby to keep an eye on it" },
          { id: "c", text: "Just close the laptop lid without locking it" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
        ],
        explanation: "An unattended, unlocked device open to budget and approval systems is an easy target — closing the lid isn't the same as locking it. Take it with you or lock it, every time."
      },
      EXECUTIVE: {
        prompt: "You need to step away briefly while your laptop, with board materials open, is on the table at a conference. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask someone nearby to keep an eye on it" },
          { id: "c", text: "Just close the laptop lid without locking it" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
        ],
        explanation: "An unattended, unlocked device with board materials open is a high-value target for theft or tampering — closing the lid isn't the same as locking the screen. Take it with you or lock it, every time."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You need to step away briefly while your laptop, logged into the client's systems, is open at a desk the client has lent you on-site. What's the safest move?",
        options: [
          { id: "a", text: "Leave it — you'll only be gone a minute" },
          { id: "b", text: "Ask someone from the client's staff to keep an eye on it" },
          { id: "c", text: "Just close the laptop lid without locking it" },
          { id: "d", text: "Lock the screen and take it with you, or don't leave it unattended at all" }
        ],
        explanation: "An unattended, unlocked device logged into a client's systems is an easy target and a breach of the confidentiality your engagement depends on — take it with you or lock it, every time."
      }
    }
  },
  {
    id: "reporting-3",
    topic: topicMap.reporting,
    correctOptionId: "a",
    default: {
      prompt: "You notice a colleague's account sending unusual messages that don't seem like something they'd normally send. It's not your account — should you still report it?",
      options: [
        { id: "a", text: "Yes — report it through the approved channel; unusual account activity affects everyone it reaches" },
        { id: "b", text: "No — it's their account, so it's their responsibility" },
        { id: "c", text: "Only mention it to them privately and leave it at that" },
        { id: "d", text: "Wait to see if they notice it themselves first" }
      ],
      explanation: "Unusual activity on someone else's account often means it's compromised, and it can be spreading further while unreported. Reporting it helps security teams act quickly, regardless of whose account it is."
    },
    variants: {
      STUDENT: {
        prompt: "You notice a classmate's account posting unusual, spammy links in a shared class group chat. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; a compromised account can affect everyone in the group" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual activity on a classmate's account often means it's compromised and could spread to everyone in the group. Reporting it helps get it addressed quickly."
      },
      LECTURER: {
        prompt: "You notice a colleague's account sending unusual bulk emails to students. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; a compromised staff account reaching students needs a fast response" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual bulk email from a colleague's account reaching students is a real, time-sensitive risk. Reporting it lets security teams contain it quickly, regardless of whose account it is."
      },
      ADMIN_STAFF: {
        prompt: "You notice a colleague's account in the admin office sending unusual bulk emails to students or applicants. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; a compromised account reaching students or applicants needs a fast response" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual bulk email from a colleague's account reaching students or applicants is a real, time-sensitive risk. Reporting it lets IT contain it quickly, regardless of whose account it is."
      },
      IT_STAFF: {
        prompt: "You notice a colleague's privileged account being used to make configuration changes that don't seem like something they'd normally make. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; unusual activity on a privileged account affects every system it can reach" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual activity on a privileged account often means it's compromised, and it can reach far more systems than a regular account. Reporting it helps security act quickly, regardless of whose account it is."
      },
      MANAGEMENT: {
        prompt: "You notice a colleague's account approving requests that don't seem like something they'd normally approve. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; unusual approval activity affects everyone downstream of it" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual activity on someone else's account often means it's compromised and could be approving things it shouldn't. Reporting it helps security act quickly, regardless of whose account it is."
      },
      EXECUTIVE: {
        prompt: "You notice a fellow executive's account sending unusual communications that don't seem like something they'd normally send. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; a compromised executive account can affect the whole organisation's reputation" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual activity on an executive account often means it's compromised, and can be used to authorise transfers or send communications under their authority. Reporting it helps security act quickly, regardless of whose account it is."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You notice a fellow auditor's account accessing client systems outside the scope of your engagement. It's not your account — should you still report it?",
        options: [
          { id: "a", text: "Yes — report it through the approved channel; unusual access affects the client's trust in the whole engagement" },
          { id: "b", text: "No — it's their account, so it's their responsibility" },
          { id: "c", text: "Only mention it to them privately and leave it at that" },
          { id: "d", text: "Wait to see if they notice it themselves first" }
        ],
        explanation: "Unusual activity on a colleague's account often means it's compromised, and out-of-scope access can breach the client's confidentiality terms for the whole engagement. Reporting it helps address it quickly, regardless of whose account it is."
      }
    }
  },
  {
    id: "reporting-4",
    topic: topicMap.reporting,
    correctOptionId: "a",
    default: {
      prompt: "A senior colleague tells you not to bother reporting a suspicious message — it's \"probably nothing\" and they don't want to \"make a fuss.\" What should you do?",
      options: [
        { id: "a", text: "Report it anyway through the approved channel — seniority doesn't change whether something is a real risk" },
        { id: "b", text: "Follow their guidance since they outrank you" },
        { id: "c", text: "Report it only if it happens again" },
        { id: "d", text: "Ask a different colleague what they think first" }
      ],
      explanation: "Security reporting exists specifically so individual judgment calls — including a senior person's — don't decide whether something gets looked at. Report it regardless of pushback."
    },
    variants: {
      STUDENT: {
        prompt: "A senior student or mentor tells you not to bother reporting a suspicious 'scholarship' email — it's \"probably nothing.\" What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — their opinion doesn't change whether it's a real risk" },
          { id: "b", text: "Follow their advice since they have more experience" },
          { id: "c", text: "Report it only if it happens again" },
          { id: "d", text: "Ask a different student what they think first" }
        ],
        explanation: "Reporting exists so that one person's opinion — even a well-meaning senior student's — doesn't decide whether a suspicious message gets looked at. Report it regardless."
      },
      LECTURER: {
        prompt: "A department head suggests not escalating a phishing attempt targeting staff, to avoid it \"reflecting badly\" on the department. What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — reputational concerns don't change whether it's a real risk" },
          { id: "b", text: "Follow their guidance since they're your department head" },
          { id: "c", text: "Report it only if someone actually falls for it" },
          { id: "d", text: "Ask a different colleague what they think first" }
        ],
        explanation: "Security reporting exists specifically so reputational or hierarchical pressure doesn't decide whether an incident gets looked at. Report it regardless of pushback."
      },
      ADMIN_STAFF: {
        prompt: "A senior colleague tells you not to bother reporting a suspicious email targeting the admin office — it's \"probably nothing.\" What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — seniority doesn't change whether something is a real risk" },
          { id: "b", text: "Follow their guidance since they outrank you" },
          { id: "c", text: "Report it only if it happens again" },
          { id: "d", text: "Ask a different colleague what they think first" }
        ],
        explanation: "Security reporting exists specifically so individual judgment calls — including a senior colleague's — don't decide whether something gets looked at. Report it regardless of pushback."
      },
      IT_STAFF: {
        prompt: "A senior colleague tells you not to bother reporting a suspicious access request — it's \"probably just a vendor being impatient.\" What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — seniority doesn't change whether something is a real risk" },
          { id: "b", text: "Follow their guidance since they outrank you" },
          { id: "c", text: "Report it only if it happens again" },
          { id: "d", text: "Ask a different colleague what they think first" }
        ],
        explanation: "Security reporting exists specifically so individual judgment calls don't decide whether a suspicious access request gets looked at. Report it regardless of pushback, especially before granting anything."
      },
      MANAGEMENT: {
        prompt: "A senior colleague tells you not to bother escalating a suspicious request — it's \"probably nothing\" and they don't want to \"make a fuss.\" What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — seniority doesn't change whether something is a real risk" },
          { id: "b", text: "Follow their guidance since they outrank you" },
          { id: "c", text: "Report it only if it happens again" },
          { id: "d", text: "Ask a different colleague what they think first" }
        ],
        explanation: "Security reporting exists specifically so individual judgment calls — including a senior person's — don't decide whether something gets looked at. Report it regardless of pushback."
      },
      EXECUTIVE: {
        prompt: "A board member suggests not escalating a suspicious request, to avoid it \"reflecting badly\" on the organisation. What should you do?",
        options: [
          { id: "a", text: "Report it anyway through the approved channel — reputational concerns don't change whether it's a real risk" },
          { id: "b", text: "Follow their guidance since they're on the board" },
          { id: "c", text: "Report it only if someone actually falls for it" },
          { id: "d", text: "Ask a different executive what they think first" }
        ],
        explanation: "Security reporting exists specifically so reputational or hierarchical pressure doesn't decide whether an incident gets looked at — this matters most at the top, where pressure to stay quiet is strongest. Report it regardless."
      },
      EXTERNAL_AUDITOR: {
        prompt: "A member of the client's staff suggests you don't bother reporting a suspicious request, to avoid \"complicating\" the engagement. What should you do?",
        options: [
          { id: "a", text: "Report it anyway through your firm's approved channel — their preference doesn't change whether it's a real risk" },
          { id: "b", text: "Follow their guidance since they're your point of contact at the client" },
          { id: "c", text: "Report it only if it happens again" },
          { id: "d", text: "Ask a different member of the audit team what they think first" }
        ],
        explanation: "Security reporting exists specifically so one party's preference — even the client's — doesn't decide whether a suspicious request gets looked at. Your independence as an auditor depends on reporting it regardless."
      }
    }
  },
  {
    id: "devices-3",
    topic: topicMap.devices,
    correctOptionId: "c",
    default: {
      prompt: "You find an unmarked USB drive in a common area. What's the safest thing to do with it?",
      options: [
        { id: "a", text: "Plug it into your work laptop to see what's on it, out of curiosity" },
        { id: "b", text: "Plug it into a personal device instead, since that's safer" },
        { id: "c", text: "Don't plug it into anything — hand it in to security or IT" },
        { id: "d", text: "Leave it exactly where it is and ignore it" }
      ],
      explanation: "Unknown USB drives are a well-known attack method — plugging one in, even out of curiosity, can silently install malware. Hand it in without connecting it to anything."
    },
    variants: {
      STUDENT: {
        prompt: "You find an unmarked USB drive on a desk in a lecture hall. What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your laptop to see what's on it, out of curiosity" },
          { id: "b", text: "Plug it into a friend's device instead, since that's safer" },
          { id: "c", text: "Don't plug it into anything — hand it in to campus security or IT" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "Unknown USB drives are a well-known attack method — plugging one in, even out of curiosity, can silently install malware. Hand it in without connecting it to anything."
      },
      LECTURER: {
        prompt: "You find a USB drive in the staff room, labeled \"exam answers.\" What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your laptop to check if it's genuine" },
          { id: "b", text: "Plug it into a shared department computer instead" },
          { id: "c", text: "Don't plug it into anything — hand it in to IT or security" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "An enticing label like \"exam answers\" is precisely what makes a dropped USB drive attack work — curiosity is the exploit. Hand it in without connecting it to anything."
      },
      ADMIN_STAFF: {
        prompt: "You find an unmarked USB drive left at the front desk. What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your office computer to see what's on it, out of curiosity" },
          { id: "b", text: "Plug it into a personal device instead, since that's safer" },
          { id: "c", text: "Don't plug it into anything — hand it in to security or IT" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "Unknown USB drives are a well-known attack method — plugging one into a computer with access to student or financial records could silently install malware. Hand it in without connecting it to anything."
      },
      IT_STAFF: {
        prompt: "You find an unmarked USB drive left near a server room. What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into a test machine to see what's on it, out of curiosity" },
          { id: "b", text: "Plug it into your own laptop instead, since that's safer" },
          { id: "c", text: "Don't plug it into anything — hand it in to security, and treat the area as worth a closer look" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "Unknown USB drives are a well-known attack method, and finding one near server infrastructure raises the stakes further — plugging it in, even on a 'test' machine, can silently install malware. Hand it in without connecting it to anything."
      },
      MANAGEMENT: {
        prompt: "You find an unmarked USB drive on a conference room table after a meeting. What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your laptop to see what's on it, out of curiosity" },
          { id: "b", text: "Plug it into a colleague's device instead, since that's safer" },
          { id: "c", text: "Don't plug it into anything — hand it in to security or IT" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "Unknown USB drives are a well-known attack method — plugging one in, even out of curiosity, can silently install malware. Hand it in without connecting it to anything."
      },
      EXECUTIVE: {
        prompt: "You find an unmarked USB drive left in your office after a visit from an external party. What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your laptop to see what's on it, out of curiosity" },
          { id: "b", text: "Plug it into your assistant's device instead, since that's safer" },
          { id: "c", text: "Don't plug it into anything — hand it in to security or IT" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "Unknown USB drives are a well-known attack method, and executives are frequently targeted this way — plugging one in, even out of curiosity, can silently install malware. Hand it in without connecting it to anything."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You find an unmarked USB drive at the client's site, labeled \"backup files.\" What's the safest thing to do with it?",
        options: [
          { id: "a", text: "Plug it into your laptop to check if it's genuine" },
          { id: "b", text: "Plug it into one of the client's computers instead" },
          { id: "c", text: "Don't plug it into anything — hand it in to the client's IT or security team" },
          { id: "d", text: "Leave it exactly where it is and ignore it" }
        ],
        explanation: "An enticing label like \"backup files\" is precisely what makes a dropped USB drive attack work — curiosity is the exploit, and plugging it in could compromise systems you're trusted to audit, not attack. Hand it in without connecting it to anything."
      }
    }
  },
  {
    id: "devices-4",
    topic: topicMap.devices,
    correctOptionId: "d",
    default: {
      prompt: "You find a free browser extension that promises to make a routine task faster. What's the safest approach before installing it on a work device?",
      options: [
        { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
        { id: "b", text: "Install it, then uninstall later if something seems off" },
        { id: "c", text: "Install it only on days you're not doing sensitive work" },
        { id: "d", text: "Check whether it's approved by IT first, or don't install it at all" }
      ],
      explanation: "Unapproved extensions and third-party tools can access far more than they claim to — browsing activity, saved logins, even typed content. Unapproved software needs a check first, not after something goes wrong."
    },
    variants: {
      STUDENT: {
        prompt: "You find a free \"essay helper\" browser extension that promises to speed up your assignments. What's the safest approach before installing it on your laptop?",
        options: [
          { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only when you're not logged into anything important" },
          { id: "d", text: "Check its permissions and reputation carefully first, or avoid installing unapproved extensions on a device you use for coursework" }
        ],
        explanation: "Unapproved extensions can access far more than they claim to — including saved logins and browsing activity on the same device you use for your student portal. Check before installing, not after."
      },
      LECTURER: {
        prompt: "You find an unapproved \"grading assistant\" plugin from an untrusted source that promises to speed up marking. What's the safest approach before installing it on your staff laptop?",
        options: [
          { id: "a", text: "Install it — it looks useful and saves time" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only on days you're not handling sensitive grades" },
          { id: "d", text: "Check whether it's approved by IT first, or don't install it at all" }
        ],
        explanation: "An unapproved plugin with access to your grading workflow can also access the student data flowing through it. Unapproved software on a staff device needs an IT check first, not after."
      },
      ADMIN_STAFF: {
        prompt: "You find a free browser extension that promises to auto-fill enrollment forms faster. What's the safest approach before installing it on your office computer?",
        options: [
          { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only on days you're not handling sensitive forms" },
          { id: "d", text: "Check whether it's approved by IT first, or don't install it at all" }
        ],
        explanation: "Unapproved extensions can access far more than they claim to — including form data and saved logins on a computer used for enrollment records. Check before installing, not after."
      },
      IT_STAFF: {
        prompt: "You find a free admin tool or script online that promises to speed up routine server maintenance. What's the safest approach before running it with elevated privileges?",
        options: [
          { id: "a", text: "Run it — it looks useful and saves time" },
          { id: "b", text: "Run it, then undo changes later if something seems off" },
          { id: "c", text: "Run it only on days you're not handling production systems" },
          { id: "d", text: "Review it and check whether it's approved first, or don't run unapproved tools with elevated privileges at all" }
        ],
        explanation: "Unapproved tools run with elevated privileges can do far more damage than they promise to save in time — including to production systems. Review and approve before running, not after."
      },
      MANAGEMENT: {
        prompt: "You find a free productivity extension that promises to streamline approvals and reporting. What's the safest approach before installing it on your work laptop?",
        options: [
          { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only on days you're not handling sensitive approvals" },
          { id: "d", text: "Check whether it's approved by IT first, or don't install it at all" }
        ],
        explanation: "Unapproved extensions can access far more than they claim to — including browsing activity and saved logins on a device used for approvals. Check before installing, not after."
      },
      EXECUTIVE: {
        prompt: "An assistant suggests installing a free scheduling or travel-planning extension to save time. What's the safest approach before it goes on your executive laptop?",
        options: [
          { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only on days you're not handling sensitive matters" },
          { id: "d", text: "Check whether it's approved by IT first, or don't install it at all" }
        ],
        explanation: "Unapproved extensions can access far more than they claim to — including browsing activity and saved logins on a device that reaches board communications and financial approvals. Check before installing, not after."
      },
      EXTERNAL_AUDITOR: {
        prompt: "You find a free document-conversion tool that promises to make reviewing client files faster. What's the safest approach before installing it on the laptop you use for the engagement?",
        options: [
          { id: "a", text: "Install it — free tools are generally fine if they have good reviews" },
          { id: "b", text: "Install it, then uninstall later if something seems off" },
          { id: "c", text: "Install it only on days you're not handling sensitive evidence" },
          { id: "d", text: "Check whether it's approved by your firm first, or don't install it at all" }
        ],
        explanation: "Unapproved tools can access far more than they claim to — including client documents and evidence on a device you use for the engagement. Check before installing, not after."
      }
    }
  }
];

const BASELINE_AUDIENCES: BaselineAudience[] = [
  "STUDENT",
  "LECTURER",
  "ADMIN_STAFF",
  "IT_STAFF",
  "MANAGEMENT",
  "EXECUTIVE",
  "EXTERNAL_AUDITOR"
];

function resolveBaselineAudience(institutionCategory: string | null | undefined): BaselineAudience | null {
  if (!institutionCategory) return null;
  return (BASELINE_AUDIENCES as string[]).includes(institutionCategory)
    ? (institutionCategory as BaselineAudience)
    : null;
}

// A small deterministic PRNG (not cryptographic — doesn't need to be) so the
// same seed always produces the same sequence. Used to pick a stable-but-
// varied subset of each topic's question pool per user, with no schema
// change and no extra write: the same (userId, topic) always resolves to
// the same draw, which is what lets serving and grading agree without
// persisting the drawn set anywhere.
function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededPick<T>(items: T[], count: number, seedKey: string): T[] {
  const random = mulberry32(hashSeed(seedKey));
  const pool = [...items];
  const picked: T[] = [];
  while (picked.length < count && pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    picked.push(pool[index]);
    pool.splice(index, 1);
  }
  return picked;
}

// Two questions are drawn per topic (5 topics × 2 = 10 total, matching the
// assessment's existing length/timing) from that topic's 4-question pool —
// so two people in the same audience no longer necessarily see the exact
// same 10 questions, on top of already seeing audience-tailored wording.
const QUESTIONS_PER_TOPIC = 2;
const BASELINE_TOPICS = Object.values(topicMap);

// The one place both serving and grading resolve a user's question set
// from — keeping them in sync matters twice over here: if a lecturer is
// served the lecturer variant but graded against the generic one, or if
// the drawn question set itself differs between the GET and the submit,
// a reordered/reworded option (or a question that was never shown) could
// silently mark a correct answer wrong. Both calls must pass the SAME
// userId and institutionCategory for that guarantee to hold.
export function resolveBaselineQuestions(userId: string, institutionCategory: string | null | undefined) {
  const audience = resolveBaselineAudience(institutionCategory);
  const seedBase = userId || "anonymous";

  return BASELINE_TOPICS.flatMap((topic) => {
    const pool = BASELINE_QUESTIONS.filter((question) => question.topic === topic);
    const drawn = seededPick(pool, QUESTIONS_PER_TOPIC, `${seedBase}:${topic}`);

    return drawn.map((question) => {
      const variant = (audience && question.variants?.[audience]) || question.default;
      return {
        id: question.id,
        topic: question.topic,
        correctOptionId: question.correctOptionId,
        prompt: variant.prompt,
        options: variant.options,
        explanation: variant.explanation
      };
    });
  });
}

export const baselineSubmissionSchema = z.object({
  answers: z.record(z.string(), z.string())
});

export async function getBaselineAssessment(userContext?: { tenantId: string; userId: string }) {
  const existingAssessment = await prisma.assessment.findFirst({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  const assessment =
    existingAssessment ??
    (await prisma.assessment.create({
      data: {
        title: "CyberAw3h Baseline Cybersecurity Assessment",
        purpose: "Measure initial cybersecurity awareness and generate adaptive risk signals."
      }
    }));

  const existingResult = userContext
    ? await prisma.assessmentResult.findFirst({
        where: { tenantId: userContext.tenantId, userId: userContext.userId, assessmentId: assessment.id },
        orderBy: { createdAt: "desc" }
      })
    : null;

  // Tailored by the logged-in account's own institution category (all 7
  // InstitutionCategory values) — no separate targeting step for the
  // learner, the login already carries this.
  const user = userContext
    ? await prisma.user.findFirst({
        where: { id: userContext.userId, tenantId: userContext.tenantId },
        select: { institutionCategory: true }
      })
    : null;
  const resolvedQuestions = resolveBaselineQuestions(userContext?.userId ?? "anonymous", user?.institutionCategory);

  return {
    assessment,
    alreadyCompleted: Boolean(existingResult),
    existingResult,
    questions: resolvedQuestions.map((question) => ({
      id: question.id,
      topic: question.topic,
      prompt: question.prompt,
      options: question.options
    }))
  };
}

export async function submitBaselineAssessment(
  tenantId: string,
  userId: string,
  input: z.infer<typeof baselineSubmissionSchema>
) {
  const { assessment, existingResult } = await getBaselineAssessment({ tenantId, userId });

  if (existingResult) {
    return { ok: false as const, reason: "You've already completed the baseline assessment." };
  }

  // Grade against the SAME variant the user was actually shown — grading
  // against the generic wording while a lecturer answered the lecturer
  // variant would silently mark correct answers wrong if any option order
  // or phrasing differs.
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { institutionCategory: true }
  });
  const resolvedQuestions = resolveBaselineQuestions(userId, user?.institutionCategory);

  const gradedQuestions = resolvedQuestions.map((question) => {
    const selectedOptionId = input.answers[question.id] ?? "";
    const isCorrect = selectedOptionId === question.correctOptionId;

    return {
      id: question.id,
      topic: question.topic,
      isCorrect,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      explanation: question.explanation
    };
  });

  const topicGroups = new Map<string, { correct: number; total: number }>();
  for (const question of gradedQuestions) {
    const group = topicGroups.get(question.topic) ?? { correct: 0, total: 0 };
    group.total += 1;
    if (question.isCorrect) group.correct += 1;
    topicGroups.set(question.topic, group);
  }

  const topicBreakdown: Record<string, number> = {};
  for (const [topic, group] of topicGroups) {
    topicBreakdown[topic] = Math.round((group.correct / group.total) * 100);
  }

  const totalCorrect = gradedQuestions.filter((question) => question.isCorrect).length;
  const overallScore = Math.round((totalCorrect / gradedQuestions.length) * 100);

  const result = await prisma.assessmentResult.create({
    data: {
      tenantId,
      userId,
      assessmentId: assessment.id,
      score: overallScore,
      topicBreakdown
    }
  });

  const risks = await Promise.all(
    Object.entries(topicBreakdown).map(([topic, awarenessScore]) => {
      const riskScore = Math.max(0, 100 - awarenessScore);
      const reason =
        riskScore >= 60
          ? "Baseline assessment indicates targeted training is required."
          : "Baseline assessment indicates acceptable awareness.";

      return prisma.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId,
            userId,
            topic
          }
        },
        update: {
          score: riskScore,
          reason
        },
        create: {
          tenantId,
          userId,
          topic,
          score: riskScore,
          reason
        }
      });
    })
  );

  return {
    ok: true as const,
    result,
    risks,
    questionResults: gradedQuestions,
    correctCount: totalCorrect,
    totalQuestions: gradedQuestions.length,
    overallRisk: Math.round(
      risks.reduce((total, risk) => total + risk.score, 0) / Math.max(risks.length, 1)
    ),
    recommendedTopics: risks
      .filter((risk) => risk.score >= 45)
      .sort((left, right) => right.score - left.score)
      .map((risk) => risk.topic)
  };
}

// Admin-triggered: lets a learner go through the baseline again from a
// genuinely fresh state - deletes their past assessment result(s) so
// alreadyCompleted goes back to false, and their risk scores so the
// dashboard/game/certificates don't keep judging them on stale evidence
// that no longer reflects a real answer they gave. Scoped to tenantId so an
// admin can only ever reset a learner in their own organization.
export async function resetLearnerBaseline(tenantId: string, userId: string) {
  const [deletedResults, deletedRisks] = await prisma.$transaction([
    prisma.assessmentResult.deleteMany({ where: { tenantId, userId } }),
    prisma.riskScore.deleteMany({ where: { tenantId, userId } })
  ]);

  return {
    deletedAssessmentResults: deletedResults.count,
    deletedRiskScores: deletedRisks.count
  };
}

export async function getMyRiskProfile(tenantId: string, userId: string) {
  const [latestResult, risks, assessmentResults, quizAttempts, gameSessions] = await Promise.all([
    prisma.assessmentResult.findFirst({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" }
    }),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      orderBy: { score: "desc" }
    }),
    prisma.assessmentResult.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" },
      take: 10
    }),
    prisma.quizAttempt.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: 20
    })
  ]);
  const profile = buildAdaptiveRiskProfile({
    riskScores: risks,
    assessmentResults,
    quizAttempts,
    gameSessions
  });

  return {
    latestResult,
    risks: profile.topics,
    overallRisk: profile.overallRisk,
    riskModel: {
      version: profile.modelVersion,
      confidence: profile.confidence,
      evidenceCounts: profile.evidenceCounts,
      signalCount: profile.signalCount
    }
  };
}
