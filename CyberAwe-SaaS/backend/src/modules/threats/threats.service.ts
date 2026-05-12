export type ThreatFeedItem = {
  id: string;
  title: string;
  topic: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  trainingNudge: string;
};

export function getThreatFeed(primaryTopic?: string): ThreatFeedItem[] {
  const feed: ThreatFeedItem[] = [
    {
      id: "credential-theft",
      title: "Credential theft remains the highest-impact awareness scenario",
      topic: "Password Security",
      severity: "HIGH",
      trainingNudge: "Prioritize MFA prompts, password reuse, and fake login-page checks."
    },
    {
      id: "invoice-phishing",
      title: "Finance-themed phishing lures are trending in institutional inboxes",
      topic: "Phishing Awareness",
      severity: "HIGH",
      trainingNudge: "Use link inspection, sender verification, and reporting drills."
    },
    {
      id: "data-sharing",
      title: "Accidental oversharing is a recurring audit evidence gap",
      topic: "Data Handling",
      severity: "MEDIUM",
      trainingNudge: "Reinforce classification, storage, and recipient-check habits."
    }
  ];

  return [...feed].sort((left, right) => {
    if (left.topic === primaryTopic) return -1;
    if (right.topic === primaryTopic) return 1;
    return 0;
  });
}
