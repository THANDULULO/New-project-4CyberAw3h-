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

// Audience categories the baseline currently tailors scenarios for. Every
// other InstitutionCategory (IT_STAFF, ADMIN_STAFF, MANAGEMENT, EXECUTIVE,
// EXTERNAL_AUDITOR) falls back to `default` below — a real, working
// distinction for the two categories most requested (students vs
// lecturers), not full coverage of every role yet.
type BaselineAudience = "STUDENT" | "LECTURER";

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
      }
    }
  }
];

function resolveBaselineAudience(institutionCategory: string | null | undefined): BaselineAudience | null {
  if (institutionCategory === "STUDENT" || institutionCategory === "LECTURER") return institutionCategory;
  return null;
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

  // Tailored by the logged-in account's own institution category (student
  // vs lecturer, for now) — no separate targeting step for the learner,
  // the login already carries this.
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
