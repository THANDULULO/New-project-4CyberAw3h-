import { ContentStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import type { CoreScenarioDefinition } from "./simulationChoices.js";

// One simulation scenario for each of the five core topics. Phishing is the email
// inbox the Lab has always had; the other four are decisions in their own setting.
// They are kept in code, like the five Learn folders, and checked on API start.
export const CORE_SCENARIOS: CoreScenarioDefinition[] = [
  {
    id: "invoice-lure",
    topicKey: "phishing",
    format: "EMAIL",
    title: "Suspicious invoice payment request",
    topic: "Phishing Awareness",
    difficulty: "FOUNDATIONAL",
    scenario:
      "A user receives an invoice email that appears to come from a trusted supplier but includes urgency, an unfamiliar sender domain, and a payment link.",
    reason: "Finance-themed lures are common and easy to miss under deadline pressure.",
    riskTags: ["phishing", "invoice", "urgency", "link inspection"],
    content: null
  },
  {
    id: "unexpected-mfa-prompt",
    topicKey: "passwords",
    format: "PROMPT",
    title: "Unexpected MFA approval prompt",
    topic: "Passwords and MFA",
    difficulty: "FOUNDATIONAL",
    scenario:
      "A learner receives an MFA push notification while not signing in and must decide whether to approve, deny, or report it.",
    reason: "MFA fatigue and accidental approval can turn a stolen password into an account takeover.",
    riskTags: ["mfa", "credentials", "unexpected prompt", "reporting"],
    content: {
      headline: "Approve sign-in?",
      context: [
        "Account: your university login",
        "Request from: an unknown device in Moscow, Russia",
        "Time: 03:12. You are not signing in."
      ],
      choices: [
        {
          id: "approve",
          label: "Tap Approve so the prompts stop",
          safe: false,
          riskDelta: 24,
          explain:
            "Approving gives an attacker a live session on your account. Repeated prompts are the attack itself, called MFA fatigue."
        },
        {
          id: "deny-report",
          label: "Tap Deny, change your password, and report it to IT",
          safe: true,
          riskDelta: -10,
          explain:
            "Denying blocks the sign-in, and a password change plus a report shuts the door and warns IT someone has your password."
        },
        {
          id: "deny-only",
          label: "Tap Deny and carry on with your day",
          safe: true,
          riskDelta: -4,
          explain:
            "Denying was right. But someone knows your password, so change it and report it too."
        },
        {
          id: "ignore",
          label: "Ignore it and wait for the prompts to stop",
          safe: false,
          riskDelta: 6,
          explain:
            "Ignoring leaves the attacker free to keep trying until you slip. Always deny an unexpected prompt."
        }
      ],
      takeaway: "If you didn't start the sign-in, deny it and tell IT."
    }
  },
  {
    id: "minimum-data-share",
    topicKey: "data",
    format: "FILE_SHARE",
    title: "Minimum data sharing decision",
    topic: "Data Handling",
    difficulty: "FOUNDATIONAL",
    scenario:
      "A project team requests a full export of personal records when only a small subset is needed for the task.",
    reason: "Privacy awareness depends on practical minimization and access-control decisions.",
    riskTags: ["privacy", "data minimization", "least privilege"],
    content: {
      headline: "Data request",
      context: [
        "From: Project team lead",
        "Asks for: the full student records export (4,200 rows with ID numbers and home addresses)",
        "Needed for: a survey mailing, which only needs names and email addresses"
      ],
      choices: [
        {
          id: "send-all",
          label: "Send the full export so they have everything they might need",
          safe: false,
          riskDelta: 16,
          explain:
            "Sharing more than the task needs puts every person in that file at risk. Share the minimum."
        },
        {
          id: "send-minimum",
          label: "Send only names and email addresses through the approved share",
          safe: true,
          riskDelta: -10,
          explain: "The minimum data, through an approved channel, is exactly right."
        },
        {
          id: "protect-all",
          label: "Email the full file, but password-protect it",
          safe: false,
          riskDelta: 8,
          explain:
            "Protecting the file doesn't fix sharing too much. The extra columns shouldn't leave at all."
        },
        {
          id: "ask-first",
          label: "Ask what it's for, then send only what the task needs",
          safe: true,
          riskDelta: -8,
          explain: "Asking about purpose first is a good habit, and sending only what's needed finishes the job."
        }
      ],
      takeaway: "Share the least data that gets the job done, and only through approved channels."
    }
  },
  {
    id: "clicked-link-report",
    topicKey: "reporting",
    format: "REPORT",
    title: "Clicked link reporting drill",
    topic: "Reporting Incidents",
    difficulty: "FOUNDATIONAL",
    scenario:
      "A learner clicked a suspicious link but entered no credentials and must decide whether and how to report the incident.",
    reason: "Early reporting gives security teams useful signals even when harm is not confirmed.",
    riskTags: ["incident reporting", "suspicious activity", "reporting"],
    content: {
      headline: "You clicked a link you weren't sure about",
      context: [
        "The email was unexpected and the link opened a blank page",
        "Nothing else seemed to happen",
        "You didn't type any password or personal details"
      ],
      choices: [
        {
          id: "do-nothing",
          label: "Do nothing, since nothing seemed to happen",
          safe: false,
          riskDelta: 12,
          explain:
            "Some links work silently in the background. Not reporting means IT can't check, or warn others who got the same email."
        },
        {
          id: "report-now",
          label: "Report it to IT security straight away, with the email and the link",
          safe: true,
          riskDelta: -10,
          explain:
            "Fast reports let IT check your device and block the link for everyone. Reporting is never a mistake."
        },
        {
          id: "delete",
          label: "Delete the email and move on",
          safe: false,
          riskDelta: 8,
          explain: "Deleting it removes the evidence IT needs. Report first, then delete."
        },
        {
          id: "tell-colleague",
          label: "Mention it to a colleague at lunch",
          safe: false,
          riskDelta: 6,
          explain: "A chat with a colleague doesn't reach the security team. Use the official reporting route."
        }
      ],
      takeaway: "Report first and quickly, even when you think no harm was done."
    }
  },
  {
    id: "public-wifi-device",
    topicKey: "devices",
    format: "DEVICE",
    title: "Public Wi-Fi device safety check",
    topic: "Device Safety",
    difficulty: "FOUNDATIONAL",
    scenario:
      "A learner is about to use an unpatched laptop over public Wi-Fi and must choose safer device and access steps.",
    reason: "Device hygiene supports awareness outcomes beyond inbox-only behavior.",
    riskTags: ["device safety", "software updates", "mobile"],
    content: {
      headline: "Free airport Wi-Fi",
      context: [
        "Your laptop has a security update you've postponed three times",
        "Network: Airport_Free (no password)",
        "You must join a work video call in 10 minutes"
      ],
      choices: [
        {
          id: "join-open",
          label: "Join the free Wi-Fi and take the call",
          safe: false,
          riskDelta: 14,
          explain:
            "An unpatched laptop on an open network is easy to attack. Anyone on that network can try."
        },
        {
          id: "update-hotspot",
          label: "Install the update first, then use your phone hotspot",
          safe: true,
          riskDelta: -10,
          explain: "Updated software on a network you control is the safest combination."
        },
        {
          id: "email-only",
          label: "Join the free Wi-Fi, but only open your work email",
          safe: false,
          riskDelta: 8,
          explain: "Limiting what you open doesn't make the network or the unpatched laptop any safer."
        },
        {
          id: "hotspot-now",
          label: "Use your phone hotspot now and run the update later today",
          safe: true,
          riskDelta: -8,
          explain: "Avoiding the open Wi-Fi is the key step. Just don't forget the update."
        }
      ],
      takeaway: "Update your devices, and avoid open Wi-Fi for work."
    }
  }
];

// Backfill for templates that predate topicKey: free-text topic to core topic.
// Anything else is left for an admin to tag.
export function topicKeyForTemplateTopic(topic: string): string | null {
  const text = topic.toLowerCase();
  if (/phish|social engineering/.test(text)) return "phishing";
  if (/password|mfa|account security/.test(text)) return "passwords";
  if (/data|privacy/.test(text)) return "data";
  if (/incident|report/.test(text)) return "reporting";
  if (/device|browsing/.test(text)) return "devices";
  return null;
}

// Make sure the five core scenarios exist and carry their topic, format and content.
// Safe to run on every start: it only touches these five platform templates.
export async function ensureCoreSimulationScenarios() {
  for (const scenario of CORE_SCENARIOS) {
    const content = scenario.content ? (scenario.content as unknown as Prisma.InputJsonValue) : Prisma.DbNull;
    await prisma.simulationTemplate.upsert({
      where: { id: scenario.id },
      create: {
        id: scenario.id,
        title: scenario.title,
        topic: scenario.topic,
        difficulty: scenario.difficulty,
        scenario: scenario.scenario,
        reason: scenario.reason,
        riskTags: scenario.riskTags,
        status: ContentStatus.PUBLISHED,
        isPlatform: true,
        topicKey: scenario.topicKey,
        format: scenario.format,
        content
      },
      update: { topicKey: scenario.topicKey, format: scenario.format, content }
    });
  }
  return CORE_SCENARIOS.length;
}
