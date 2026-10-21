import { type CoreTopicKey } from "./coreTopics";
const API_BASE = "/api";

export type LoginResponse = {
  accessToken: string;
  refreshTokenExpiresAt: string;
  session: {
    id: string;
    expiresAt: string;
  };
  user: {
    id: string;
    email: string;
    displayName: string;
    departmentId: string | null;
    department: string | null;
    institutionCategory: string;
    roles: string[];
    permissions: string[];
    preferences?: UserPreferences;
    defaultRoute: string;
    mustChangePassword: boolean;
    mustAcceptPrivacy?: boolean;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    branding: {
      productName: string;
      logoUrl: string | null;
      primaryColor: string;
      accentColor: string;
    } | null;
  };
};

export type UserPreferences = {
  theme: "system" | "light" | "dark";
  notificationsEmail: boolean;
  notificationsInApp: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  reducedMotion: boolean;
  language: string;
};

export type DashboardMetrics = {
  users: number;
  departments: number;
  completionRate: number;
  highRiskUsers: number;
  openComplianceItems: number;
  phishingClickRate: number;
  averageRisk: number;
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type AdminAnalyticsInsights = {
  modelVersion: string;
  riskConfidence?: string;
  riskEvidence?: RiskEvidenceCounts;
  riskSignalCount?: number;
  topRiskTopics?: RiskScore[];
  readinessScore: number | null;
  projectedRiskIn30Days: number | null;
  behavioralRiskForecast?: {
    trend: "INSUFFICIENT_DATA" | "RISING" | "IMPROVING" | "STABLE";
    confidence: string;
    riskDelta: number | null;
    drivers: string[];
    intervention: string;
  };
  reportResponseRate: number;
  engagementScore: number;
  riskDistribution: Array<{
    label: string;
    min: number;
    max: number;
    count: number;
  }>;
  departmentRisk: Array<{
    departmentId: string;
    department: string;
    users: number;
    averageRisk: number | null;
    highRiskUsers: number;
    completionRate: number;
  }>;
  categoryRisk: Array<{
    category: string;
    users: number;
    averageRisk: number | null;
  }>;
  trainingTrend: Array<{
    key: string;
    label: string;
    assigned: number;
    completed: number;
  }>;
  phishingSignals: Array<{
    action: string;
    count: number;
  }>;
  behaviorEvidence: BehaviorEvidence;
  gameBehavior: {
    summary: {
      sessions: number;
      passed: number;
      failed: number;
      abandoned: number;
      passRate: number;
      averageStars: number;
      telemetryEvents: number;
      riskSignals: number;
    };
    behaviorAreas: Array<{
      behavior: string;
      label: string;
      events: number;
      riskDelta: number;
      sessions: number;
    }>;
    topicRisk: Array<{
      topic: string;
      sessions: number;
      passRate: number;
      averageStars: number;
      riskDelta: number;
      topReason: string | null;
    }>;
    weakTopics: Array<{
      topic: string;
      sessions: number;
      passRate: number;
      averageStars: number;
      riskDelta: number;
      topReason: string | null;
    }>;
    improvementTrend: Array<{
      key: string;
      label: string;
      sessions: number;
      passRate: number;
      averageScore: number;
      riskDelta: number;
    }>;
    riskScoreImpact: {
      riskIncreasedBy: number;
      riskReducedBy: number;
      netRiskDelta: number;
      explanation: string;
    };
    departmentSignals: Array<{
      departmentId: string | null;
      department: string;
      users: number;
      sessions: number;
      passRate: number;
      averageStars: number;
      riskDelta: number;
    }>;
    learnerSignals: Array<{
      userId: string;
      displayName: string;
      email: string;
      department: string | null;
      sessions: number;
      passRate: number;
      averageStars: number;
      riskDelta: number;
      topTopic: string | null;
      lastPlayedAt: string | null;
    }>;
  };
  contentEffectiveness: Array<{
    campaignId: string;
    campaign: string;
    module: string;
    topic: string;
    assigned: number;
    completed: number;
    completionRate: number;
    status: string;
  }>;
  recommendedActions: Array<{
    title: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
    rationale: string;
  }>;
};

export type Department = {
  id: string;
  name: string;
  _count?: {
    users: number;
  };
};

export type TenantUser = {
  id: string;
  email: string;
  displayName: string;
  status: string;
  institutionCategory: string;
  authProvider: string;
  externalId: string | null;
  lastLoginAt: string | null;
  department: Department | null;
  roles: string[];
  averageRisk: number | null;
  createdAt?: string;
};

export type UserImportRow = {
  email: string;
  displayName: string;
  departmentName?: string;
  institutionCategory?: string;
  role?: string;
  roles?: string;
  authProvider?: string;
  externalId?: string;
  status?: string;
  password?: string;
};

export type UserImportError = {
  row: number;
  email?: string;
  field?: string;
  reason: string;
};

export type UserImportCredential = {
  row: number;
  email: string;
  temporaryPassword: string;
};

export type UserImportRecord = {
  id: string;
  fileName: string;
  totalRows: number;
  importedRows: number;
  failedRows: number;
  validationErrors?: UserImportError[] | null;
  createdAt: string;
  createdBy?: {
    id: string;
    displayName: string;
    email: string;
  } | null;
};

export type BaselineQuestionOption = {
  id: string;
  text: string;
};

export type BaselineQuestion = {
  id: string;
  topic: string;
  prompt: string;
  options: BaselineQuestionOption[];
};

export type BaselineQuestionResult = {
  id: string;
  topic: string;
  isCorrect: boolean;
  selectedOptionId: string;
  correctOptionId: string;
  explanation: string;
};

export type BaselineExistingResult = {
  id: string;
  score: number;
  topicBreakdown: Record<string, number>;
  createdAt: string;
};

export type RiskScore = {
  id: string;
  topic: string;
  score: number;
  reason: string | null;
  sources?: string[];
  signalCount?: number;
};

export type RiskEvidenceCounts = {
  assessment: number;
  quiz: number;
  game: number;
  simulation: number;
  stored_score: number;
};

export type BehaviorEvidence = {
  summary: {
    totalEvents: number;
    activeLearners: number;
    contentStarted: number;
    contentCompleted: number;
    quizOpened: number;
    quizSubmitted: number;
    simulationsOpened: number;
    simulationActions: number;
    gamesStarted: number;
    gameCompleted: number;
    rushedAttempts: number;
    averageDurationSeconds: number | null;
  };
  byEventType: Array<{
    eventType: string;
    label: string;
    count: number;
  }>;
  riskSignals: Array<{
    riskSignal: string;
    label: string;
    count: number;
  }>;
  departmentActivity: Array<{
    departmentId: string | null;
    department: string;
    users: number;
    events: number;
    rushedAttempts: number;
    quizSubmissions: number;
    simulationActions: number;
    gameCompletions: number;
  }>;
  recentEvents: Array<{
    id: string;
    eventType: string;
    label: string;
    learner: string;
    email: string;
    department: string;
    topic: string;
    riskSignal: string | null;
    riskLabel: string | null;
    durationSeconds: number | null;
    createdAt: string;
  }>;
};

export type AdaptiveRecommendation = {
  id: string;
  title: string;
  reason: string;
  source: string;
  priority: string;
  topic: string;
};

export type PersonalizedLearningInsight = {
  id: string;
  title: string;
  detail: string;
  signal: string;
  priority: "high" | "medium" | "low" | "positive";
  topic: string;
  actionLabel: string;
};

export type ThreatFeedItem = {
  id: string;
  title: string;
  topic: string;
  severity: string;
  trainingNudge: string;
};

export type PlatformContentModule = {
  id: string;
  title: string;
  topic: string;
  summary: string | null;
  body: string | null;
  videoUrl: string | null;
  contentType: string;
  difficulty: string;
  estimatedMinutes: number | null;
  targetCategories: string[];
  riskTags: string[];
  status: string;
  isPlatform: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CyberModStoreModule = PlatformContentModule & {
  isExtracted: boolean;
  tenantModuleId: string | null;
};

export type ContentQuizQuestion = {
  id: string;
  tenantId: string | null;
  moduleId: string;
  topic: string;
  riskTag: string;
  prompt: string;
  options: Array<{
    id: string;
    text: string;
  }>;
  correctOptionId: string;
  explanation: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type AdaptiveFeed = {
  profile: {
    overallRisk: number | null;
    cyberChips: number;
    maxCyberChips: number;
    xp: number;
    department: string | null;
    highestRisk: RiskScore | null;
    riskTopics?: RiskScore[];
    riskModel?: {
      version: string;
      confidence: string;
      evidenceCounts: RiskEvidenceCounts;
      signalCount: number;
    };
  };
  recommendations: AdaptiveRecommendation[];
  personalizedInsights?: PersonalizedLearningInsight[];
  recommendedModules: PlatformContentModule[];
  learningPlan?: {
    model: string;
    focusTopic: string;
    riskScore: number | null;
    steps: Array<{
      id: string;
      mode: string;
      title: string;
      reason: string;
      estimatedMinutes: number;
      topic: string;
      priority: string;
    }>;
  };
  audioBriefing?: {
    title: string;
    voice: string;
    durationSeconds: number;
    transcript: string;
    checkpoints: string[];
  };
  threatFeed: ThreatFeedItem[];
  gamePlan: {
    topic: string;
    stageTitle: string;
    chipCostOnFail: number;
    xpReward: number;
  };
  simulationPlan: {
    topic: string;
    difficulty: string;
    reason: string;
  };
};

export type AiDraft = {
  id: string;
  moduleId: string | null;
  draftType: string;
  status: string;
  prompt: string;
  output: Record<string, unknown>;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
  module?: {
    id: string;
    title: string;
    topic: string;
  } | null;
};

export type SimulationTemplateRecord = {
  id: string;
  tenantId: string | null;
  title: string;
  topic: string;
  difficulty: string;
  scenario: string;
  reason: string;
  riskTags: string[];
  status: string;
  isPlatform: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SimulationCampaignAttempt = {
  id: string;
  tenantId: string;
  userId: string;
  templateId: string;
  status: string;
  assignedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  outcome: string | null;
  riskDelta: number;
  feedback: string | null;
  template: SimulationTemplateRecord;
  user: {
    id: string;
    displayName: string;
    email: string;
    institutionCategory: string;
    department: Department | null;
  };
};

export type CampaignAssignment = {
  id: string;
  assignedAt: string;
  completedAt: string | null;
  quizAttempts?: QuizAttempt[];
  user: {
    id: string;
    displayName: string;
    email: string;
    institutionCategory: string;
    department: Department | null;
  };
};

export type TrainingAssignment = {
  id: string;
  assignedAt: string;
  completedAt: string | null;
  quizAttempts?: QuizAttempt[];
  campaign: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    dueDate: string | null;
    contentModule: PlatformContentModule | null;
  };
};

export type QuizQuestion = {
  id: string;
  topic: string;
  riskTag: string;
  prompt: string;
  options: {
    id: string;
    text: string;
  }[];
  explanation: string;
};

export type QuizAttempt = {
  id: string;
  score: number;
  passed: boolean;
  weakTopics: string[];
  answers: unknown;
  topicBreakdown: unknown;
  createdAt: string;
};

export type QuizResult = {
  score: number;
  passed: boolean;
  passScore: number;
  correctAnswers: number;
  totalQuestions: number;
  weakTopics: string[];
  questions: {
    id: string;
    topic: string;
    riskTag: string;
    prompt: string;
    selectedOptionId: string;
    selectedOptionText: string;
    correctOptionId: string;
    correctOptionText: string;
    isCorrect: boolean;
    explanation: string;
    microLesson: null | {
      title: string;
      missedSignal: string;
      watchFor: string[];
      safeAction: string;
      nextPractice: string;
    };
  }[];
};

export type GameChipState = {
  chips: number;
  maxChips: number;
  regenIntervalMinutes: number;
  nextRegenerationAt: string | null;
};

export type GameStage = {
  id: string;
  title: string;
  world: string;
  topic: string;
  levelNumber: number;
  difficulty: string;
  objectives: unknown;
  maxMoves: number | null;
  chipCostOnFail: number;
  xpReward: number;
  isPlatform: boolean;
  audienceRole?: string | null;
  best: {
    stars: number;
    score: number;
  };
  unlocked: boolean;
  // True when this stage's world opened early because of an active campaign
  // assigned on this topic, rather than by clearing the star gate normally.
  unlockedByCampaign?: boolean;
  // True for stages in the one world currently recommended for this learner
  // (their highest-risk topic, from the adaptive risk profile).
  isRecommendedZone?: boolean;
  relatedQuizPassed: boolean;
  worldProgress?: {
    world: string;
    earnedStars: number;
    totalPossibleStars: number;
    minStarsToAdvance: number;
    goldThreshold: number;
    isGold: boolean;
  };
  worldGatePending?: {
    world: string;
    earnedStars: number;
    totalPossibleStars: number;
    minStarsToAdvance: number;
    goldThreshold: number;
    isGold: boolean;
  } | null;
};

export type GameProfile = {
  xp: number;
  chips: number;
  maxChips: number;
  regenIntervalMinutes: number;
  nextRegenerationAt: string | null;
  stars: Record<string, number>;
  completedSessions: number;
  recentSessions: unknown[];
};

export type GameSession = {
  id: string;
  stageId: string | null;
  topic: string;
  outcome: string;
  score: number;
  stars: number;
  xpEarned: number;
  chipsConsumed: number;
  telemetryEvents?: unknown;
  riskSignals?: unknown;
  completedAt: string | null;
};

export type GameCoachingFeedback = {
  summary: string;
  microLesson: {
    title: string;
    durationSeconds: number;
    bullets: string[];
    retryPrompt: string;
  };
  mistakeInsights: Array<{
    type: string;
    title: string;
    detail: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
  }>;
  adaptiveNextStep: {
    label: string;
    reason: string;
    difficulty: "EASIER_RETRY" | "SAME_RETRY" | "NEXT_MISSION" | "ADVANCED_CHALLENGE";
  };
  rolePractice: Array<{
    role: string;
    scenario: string;
  }>;
  teamSignal: {
    label: string;
    metric: string;
  };
};

export type GameLeaderboardScope = "global" | "department";
export type GameLeaderboardPeriod = "weekly" | "monthly" | "all";

export type GameLeaderboardEntry = {
  rank: number;
  isCurrentUser: boolean;
  userId: string;
  displayName: string;
  department: string | null;
  xp: number;
  stars: number;
  passRate: number;
  completedMissions: number;
  attempts: number;
  bestScore: number;
  leaderboardScore: number;
  lastPlayedAt: string | null;
};

export type GameLeaderboard = {
  scope: GameLeaderboardScope;
  period: GameLeaderboardPeriod;
  generatedAt: string;
  summary: {
    participants: number;
    sessions: number;
    department: string | null;
  };
  entries: GameLeaderboardEntry[];
  currentUser: GameLeaderboardEntry | null;
};

export type Campaign = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  audienceDepartmentId: string | null;
  audienceRole: string | null;
  audienceCategory: string | null;
  contentModule: PlatformContentModule | null;
  assignments: CampaignAssignment[];
};

export type CampaignEvidenceSummary = {
  assigned: number;
  completed: number;
  pending: number;
  inProgress: number;
  overdue: number;
  completionRate: number;
  quizAttempts: number;
  passRate: number;
  averageQuizScore: number | null;
};

export type CampaignDepartmentBreakdown = {
  departmentId: string | null;
  department: string;
  assigned: number;
  completed: number;
  overdue: number;
  quizAttempts: number;
  completionRate: number;
  averageQuizScore: number | null;
};

export type CampaignWeakTopic = {
  topic: string;
  count: number;
};

export type CampaignEvidenceEvent = {
  id: string;
  type: "ASSIGNED" | "QUIZ_ATTEMPT" | "COMPLETED";
  occurredAt: string;
  title: string;
  detail: string;
  score: number | null;
  passed: boolean | null;
  user: CampaignAssignment["user"];
};

export type CampaignRecommendedAction = {
  id: string;
  label: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  rationale: string;
};

export type CampaignDetailResponse = {
  campaign: Campaign;
  summary: CampaignEvidenceSummary;
  departmentBreakdown: CampaignDepartmentBreakdown[];
  weakTopics: CampaignWeakTopic[];
  evidenceTimeline: CampaignEvidenceEvent[];
  recommendedActions: CampaignRecommendedAction[];
};

export type CampaignAudienceUser = {
  id: string;
  displayName: string;
  email: string;
  departmentId: string | null;
  institutionCategory: string;
  roles: string[];
};

export type TenantSector = "HIGHER_EDUCATION" | "FINANCIAL_SERVICES" | "HEALTHCARE" | "GOVERNMENT" | "CORPORATE" | "OTHER";

export type InstitutionSettings = {
  id: string;
  name: string;
  slug: string;
  sector: TenantSector;
  isPilot: boolean;
  maxCyberChips: number;
  cyberChipRegenMinutes: number;
  branding: {
    productName: string;
    logoUrl: string | null;
    primaryColor: string;
    accentColor: string;
    signatureUrl: string | null;
    signerName: string | null;
    signerTitle: string | null;
    cosignerName: string | null;
    cosignerTitle: string | null;
  } | null;
};

export type PlatformInstitution = {
  id: string;
  name: string;
  institutionId: string;
  sector: TenantSector;
  isPilot: boolean;
  maxCyberChips: number;
  cyberChipRegenMinutes: number;
  branding: InstitutionSettings["branding"];
  erasedAt: string | null;
  erasedReason: string | null;
  counts: {
    users: number;
    departments: number;
    campaigns: number;
    modules: number;
    auditLogs: number;
  };
};

export type PlatformAuditEvent = {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRoles: string[];
  action: string;
  targetType: string;
  targetId: string | null;
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  sourceIp: string | null;
  userAgent: string | null;
  requestId: string | null;
  reason: string | null;
  eventHash: string;
  previousHash: string | null;
  metadata: unknown;
  createdAt: string;
};

export type ComplianceReport = {
  id: string;
  title: string;
  format: string;
  status: string;
  description: string;
};

export type ComplianceReportsResponse = {
  reports: ComplianceReport[];
  summary: {
    users: number;
    departments: number;
    campaigns: number;
    assignedTraining: number;
    completedTraining: number;
    completionRate: number;
    averageRisk: number | null;
    behaviorEvents?: number;
  };
  executiveSummary?: {
    readinessScore: number | null;
    completionRate: number;
    averageRisk: number | null;
    riskReduction: number;
    evidenceSignals: number;
    behaviorEvents: number;
    departmentsCovered: number;
    reportStatus: string;
  };
  trainingEvidence?: {
    assigned: number;
    completed: number;
    overdue: number;
    completionRate: number;
    departmentsCovered: number;
    topicsCovered: number;
    quizAttempts: number;
    quizPassRate: number;
    averageQuizScore: number | null;
  };
  riskReductionTrend?: Array<{
    key: string;
    label: string;
    riskScore: number | null;
    evidenceCount: number;
  }>;
  departmentCoverage?: Array<{
    departmentId: string | null;
    department: string;
    users: number;
    assigned: number;
    completed: number;
    completionRate: number;
    averageQuizScore: number | null;
    averageRisk: number | null;
  }>;
  highRiskTopics: RiskScore[];
  riskModel?: {
    version: string;
    confidence: string;
    evidenceCounts: RiskEvidenceCounts;
    signalCount: number;
  };
  campaignDrilldowns: Array<{
    id: string;
    name: string;
    module: string;
    topic: string;
    status: string;
    dueDate: string | null;
    assigned: number;
    completed: number;
    overdue: number;
    departments: number;
    completionRate: number;
    averageQuizScore: number | null;
  }>;
  recentAssessmentResults: Array<{
    id: string;
    score: number;
    createdAt: string;
    user: {
      displayName: string;
      email: string;
    };
  }>;
};

export type ComplianceReportExport = {
  fileName: string;
  content: Blob;
  mimeType: string;
};

export type ExportFormat = "csv" | "pdf" | "xlsx";

export type FaqEntry = {
  id: string;
  question: string;
  answer: string;
  topic?: string | null;
};

export type PhishingSimulation = {
  id: string;
  templateId: string;
  title: string;
  topic: string;
  difficulty: string;
  status: string;
  reason: string;
  scenario?: string;
  riskTags?: string[];
  // Which of the five core topics this scenario practises.
  topicKey?: CoreTopicKey | null;
  // True for the one scenario per topic that the Lab's topic cards open.
  isCore?: boolean;
  // EMAIL is the phishing inbox; the other formats are answered by picking a choice.
  format?: "EMAIL" | "PROMPT" | "FILE_SHARE" | "REPORT" | "DEVICE";
  screen?: { headline: string; context: string[]; choices: Array<{ id: string; label: string }> } | null;
  lastAction?: string | null;
  completedAt?: string | null;
  runId?: string | null;
  runName?: string | null;
  runType?: string | null;
  stageIndex?: number;
  totalInRun?: number;
  isLocked?: boolean;
};

export type RemediationStatus = {
  hasPendingRemediation: boolean;
  pendingRunId: string | null;
  pendingRunName: string | null;
  pendingStagesLeft: number;
};

export type SimulationPushUser = {
  userId: string;
  displayName: string;
  email: string;
  department: string | null;
  clickedAt: string | null;
  reportedAt: string | null;
  runId: string;
};

export type SimulationPush = {
  pushId: string;
  name: string;
  createdAt: string;
  userCount: number;
  clickedCount: number;
  reportedCount: number;
  ignoredCount: number;
  clickRate: number;
  reportRate: number;
  users: SimulationPushUser[];
};

export type SimulationAttemptRecord = {
  id: string;
  tenantId: string;
  userId: string;
  templateId: string;
  status: string;
  assignedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  outcome: string | null;
  riskDelta: number;
  feedback: string | null;
};

export type SimulationEventRecord = {
  id: string;
  tenantId: string;
  userId: string;
  attemptId: string;
  templateId: string;
  action: string;
  topic: string;
  riskDelta: number;
  riskScore: number;
  recommendation: string;
  createdAt: string;
};

export type NotificationRecord = {
  id: string;
  tenantId: string;
  userId: string | null;
  type: string;
  title: string;
  message: string;
  targetUrl: string | null;
  dedupeKey: string | null;
  metadata: unknown;
  readAt: string | null;
  dismissedAt: string | null;
  createdAt: string;
};

export type EmailDeliveryLogRecord = {
  id: string;
  tenantId: string;
  userId: string | null;
  notificationId: string | null;
  recipientEmail: string;
  subject: string;
  status: "SENT" | "FAILED";
  provider: string;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
  sentAt: string | null;
  failedAt: string | null;
  user: {
    displayName: string;
    email: string;
  } | null;
};

export type EmailDeliverySummary = {
  total: number;
  sentLast30Days: number;
  failedLast30Days: number;
  uniqueRecipientsLast30Days: number;
  failureRateLast30Days: number;
};

export type TenantSessionRecord = {
  id: string;
  sourceIp: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
  isCurrentSession: boolean;
  user: {
    id: string;
    displayName: string;
    email: string;
    roles: string[];
  };
};

export async function apiFetch<T>(path: string, token?: string, options: RequestInit = {}): Promise<T> {
  return request<T>(path, token, options);
}

// Reads (GET) are safe to repeat, so a brief outage (the API restarting, a dropped
// connection, a 502/503/504 from the proxy) is retried a couple of times before the
// learner ever sees an error. Writes are never retried, so nothing is submitted twice.
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const READ_RETRY_DELAYS_MS = [500, 1500, 3000];

async function fetchWithReadRetry(url: string, init: RequestInit): Promise<Response> {
  const isRead = !init.method || init.method.toUpperCase() === "GET";
  if (!isRead) return fetch(url, init);

  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, init);
      if (!RETRYABLE_STATUS.has(response.status) || attempt >= READ_RETRY_DELAYS_MS.length) return response;
    } catch (error) {
      if (attempt >= READ_RETRY_DELAYS_MS.length) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, READ_RETRY_DELAYS_MS[attempt]));
  }
}

async function request<T>(path: string, token?: string, options: RequestInit = {}): Promise<T> {
  const response = await fetchWithReadRetry(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    notifyAuthExpired(response.status, token);
    notifyWorkspaceFrozen(response.status, body);
    throw new Error(body.message ?? "CyberAw3h request failed.");
  }

  return response.json() as Promise<T>;
}

async function requestMultipart<T>(path: string, token: string, formData: FormData): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    credentials: "include",
    // No Content-Type here - the browser sets multipart/form-data with the
    // correct boundary itself; setting it manually breaks the upload.
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    notifyAuthExpired(response.status, token);
    notifyWorkspaceFrozen(response.status, body);
    throw new Error(body.message ?? "CyberAw3h request failed.");
  }

  return response.json() as Promise<T>;
}

// fetch() can't report upload progress, and a 100MB+ video upload with a frozen
// button looks broken - XHR gives real progress events.
function uploadWithProgress<T>(
  path: string,
  token: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    xhr.withCredentials = true;
    // No Content-Type: the browser sets multipart/form-data with the boundary.
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: { message?: string } = {};
      try {
        body = JSON.parse(xhr.responseText) as { message?: string };
      } catch {
        // non-JSON error body (e.g. a proxy error page) - fall through to the generic message
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as T);
        return;
      }

      notifyAuthExpired(xhr.status, token);
      notifyWorkspaceFrozen(xhr.status, body);
      const tooLarge = xhr.status === 413 ? "That file is too large to upload." : undefined;
      reject(new Error(body.message ?? tooLarge ?? "CyberAw3h request failed."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(formData);
  });
}

async function requestFile(path: string, token?: string, options: RequestInit = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    notifyAuthExpired(response.status, token);
    notifyWorkspaceFrozen(response.status, body);
    throw new Error(body.message ?? "CyberAw3h request failed.");
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const fileName = disposition.match(/filename="(?<fileName>[^"]+)"/)?.groups?.fileName ?? "cyberaw3h-export";

  return {
    fileName,
    mimeType: response.headers.get("Content-Type") ?? "application/octet-stream",
    content: await response.blob()
  };
}

function notifyAuthExpired(status: number, token?: string) {
  if (status !== 401 || !token || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("cyberaw3h-auth-expired"));
}

// The backend only ever returns 402 + frozen:true for a workspace past its
// billing grace period (see isTenantFrozen in the backend auth middleware)
// — TENANT_ADMIN never gets this response at all, so there's no role check
// needed here, just react to the signal.
function notifyWorkspaceFrozen(status: number, body: { frozen?: boolean; message?: string }) {
  if (status !== 402 || !body.frozen || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("cyberaw3h-workspace-frozen", { detail: { message: body.message } }));
}

export function login(payload: { institutionId: string; email: string; password: string }) {
  return request<LoginResponse>("/auth/login", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function forgotPassword(payload: { institutionId: string; email: string }) {
  return request<{ message: string }>("/auth/forgot-password", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function resetPassword(payload: { token: string; newPassword: string }) {
  return request<{ message: string }>("/auth/reset-password", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function changePassword(
  token: string,
  payload: { currentPassword: string; newPassword: string }
) {
  return request<{ message: string }>("/auth/change-password", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function acceptPrivacyPolicy(token: string, version: string) {
  return request<{ message: string; version: string }>("/auth/accept-privacy", token, {
    method: "POST",
    body: JSON.stringify({ version })
  });
}

export function refreshSession() {
  return request<LoginResponse>("/auth/refresh", undefined, {
    method: "POST"
  });
}

export function logoutSession(token: string) {
  return request<{ message: string }>("/auth/logout", token, {
    method: "POST"
  });
}

export function resolveInstitution(institutionId: string) {
  return request<{
    institution: {
      id: string;
      name: string;
      institutionId: string;
      branding: InstitutionSettings["branding"];
    };
  }>(`/tenants/resolve/${encodeURIComponent(institutionId)}`);
}

export function getDashboard(token: string) {
  return request<{ metrics: DashboardMetrics; insights: AdminAnalyticsInsights }>(
    "/analytics/dashboard",
    token
  );
}

export function getPeople(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const params = new URLSearchParams();
  if (pagination.page) params.set("page", pagination.page.toString());
  if (pagination.pageSize) params.set("pageSize", pagination.pageSize.toString());
  const query = params.toString() ? `?${params.toString()}` : "";

  return request<{ departments: Department[]; users: TenantUser[]; pagination: PaginationMeta }>(
    `/users${query}`,
    token
  );
}

// getPeople({ pageSize: 100 }) silently truncated any tenant with more than 100
// users everywhere the People list is used - not just the People page, but
// dashboard summary counts and department breakdowns derived from that same
// array. This fetches every page and merges them, so callers always get the
// tenant's complete roster instead of an arbitrary first slice of it.
export async function getAllPeople(token: string): Promise<{ departments: Department[]; users: TenantUser[] }> {
  const pageSize = 200;
  const first = await getPeople(token, { page: 1, pageSize });
  const users = [...first.users];

  if (first.pagination.totalPages > 1) {
    const remainingPages = await Promise.all(
      Array.from({ length: first.pagination.totalPages - 1 }, (_, index) =>
        getPeople(token, { page: index + 2, pageSize })
      )
    );
    for (const page of remainingPages) {
      users.push(...page.users);
    }
  }

  return { departments: first.departments, users };
}

export function getPlatformInstitutions(token: string) {
  return request<{ institutions: PlatformInstitution[] }>("/tenants", token);
}

export function createPlatformInstitution(
  token: string,
  payload: {
    name: string;
    institutionId: string;
    sector: TenantSector;
    productName: string;
    logoUrl?: string;
    primaryColor: string;
    accentColor: string;
    maxCyberChips: number;
    cyberChipRegenMinutes: number;
  }
) {
  return request<{ institution: PlatformInstitution }>("/tenants", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updatePlatformInstitution(
  token: string,
  tenantId: string,
  payload: Partial<{
    name: string;
    institutionId: string;
    sector: TenantSector;
    productName: string;
    logoUrl: string;
    primaryColor: string;
    accentColor: string;
    maxCyberChips: number;
    cyberChipRegenMinutes: number;
  }>
) {
  return request<{ institution: PlatformInstitution }>(`/tenants/${encodeURIComponent(tenantId)}`, token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function eraseInstitution(token: string, tenantId: string, reason: string) {
  return request<{
    institution: { id: string; erasedAt: string; erasedReason: string; erasedUserCount: number };
  }>(`/tenants/${encodeURIComponent(tenantId)}/erase`, token, {
    method: "POST",
    body: JSON.stringify({ reason })
  });
}

export function uploadPlatformInstitutionLogo(token: string, tenantId: string, file: File) {
  const formData = new FormData();
  formData.append("logo", file);
  return requestMultipart<{ branding: NonNullable<PlatformInstitution["branding"]> }>(
    `/tenants/${encodeURIComponent(tenantId)}/logo`,
    token,
    formData
  );
}

export function uploadCurrentTenantLogo(token: string, file: File) {
  const formData = new FormData();
  formData.append("logo", file);
  return requestMultipart<{ branding: NonNullable<InstitutionSettings["branding"]> }>(
    "/tenants/current/logo",
    token,
    formData
  );
}

export function createInstitutionAdmin(
  token: string,
  tenantId: string,
  payload: {
    email: string;
    displayName: string;
    password: string;
    departmentName?: string;
  }
) {
  return request<{
    admin: {
      id: string;
      email: string;
      displayName: string;
      department: Department | null;
      roles: string[];
    };
  }>(`/tenants/${encodeURIComponent(tenantId)}/admins`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function resetInstitutionAdminPassword(
  token: string,
  tenantId: string,
  payload: {
    email: string;
    password: string;
  }
) {
  return request<{
    message: string;
    admin: {
      id: string;
      email: string;
      displayName: string;
    };
  }>(`/tenants/${encodeURIComponent(tenantId)}/admins/password-reset`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getPlatformAuditLog(token: string) {
  return request<{
    summary: { institutions: number; users: number; auditEvents: number };
    events: PlatformAuditEvent[];
  }>("/tenants/platform/audit-log", token);
}

export function getAuditLog(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 50;

  return request<{ events: PlatformAuditEvent[]; pagination: PaginationMeta }>(
    `/audit?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function exportAuditLog(token: string, format: ExportFormat = "csv") {
  return requestFile(`/audit/export/${format}?limit=500`, token);
}

export function getInstitutionSettings(token: string) {
  return request<{ institution: InstitutionSettings }>("/tenants/current/settings", token);
}

export function updateInstitutionSettings(
  token: string,
  payload: {
    name?: string;
    sector?: TenantSector;
    productName?: string;
    logoUrl?: string;
    primaryColor?: string;
    accentColor?: string;
    maxCyberChips?: number;
    cyberChipRegenMinutes?: number;
    signerName?: string;
    signerTitle?: string;
    cosignerName?: string;
    cosignerTitle?: string;
  }
) {
  return request<{ institution: InstitutionSettings }>("/tenants/current/settings", token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function uploadCertificateSignature(token: string, file: File) {
  const formData = new FormData();
  formData.append("signature", file);
  return requestMultipart<{ branding: NonNullable<InstitutionSettings["branding"]> }>(
    "/tenants/current/certificate-signature",
    token,
    formData
  );
}

export function getUserPreferences(token: string) {
  return request<{ preferences: UserPreferences }>("/settings/me/preferences", token);
}

export function updateUserPreferences(token: string, payload: Partial<UserPreferences>) {
  return request<{ preferences: UserPreferences }>("/settings/me/preferences", token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function getMyNotifications(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 20;

  return request<{
    muted: boolean;
    unreadCount: number;
    notifications: NotificationRecord[];
    pagination: PaginationMeta;
  }>(
    `/notifications/me?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function markNotificationRead(token: string, notificationId: string) {
  return request<{ notification: NotificationRecord }>(
    `/notifications/${encodeURIComponent(notificationId)}/read`,
    token,
    { method: "POST" }
  );
}

export function markAllNotificationsRead(token: string) {
  return request<{ updatedCount: number }>("/notifications/me/read-all", token, {
    method: "POST"
  });
}

export function dismissNotification(token: string, notificationId: string) {
  return request<{ notification: NotificationRecord }>(
    `/notifications/${encodeURIComponent(notificationId)}/dismiss`,
    token,
    { method: "POST" }
  );
}

export function sendAdminAnnouncement(
  token: string,
  payload: {
    subject: string;
    message: string;
    audience: "all" | "department" | "role" | "campaign" | "overdue";
    departmentId?: string;
    role?: string;
    campaignId?: string;
    targetUrl?: string;
  }
) {
  return request<{ matchedUsers: number; notificationCount: number }>("/notifications/admin/announcements", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function sendAdminWeeklyDigest(
  token: string,
  payload: {
    audience: "all" | "department" | "role";
    departmentId?: string;
    role?: string;
  }
) {
  return request<{ matchedUsers: number; notificationCount: number }>("/notifications/admin/weekly-digest", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getEmailDeliveryLogs(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 20;

  return request<{ logs: EmailDeliveryLogRecord[]; summary: EmailDeliverySummary; pagination: PaginationMeta }>(
    `/notifications/admin/email-deliveries?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function getTenantSessions(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 50;

  return request<{ sessions: TenantSessionRecord[]; pagination: PaginationMeta }>(
    `/sessions?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function revokeTenantSession(token: string, sessionId: string) {
  return request<{ session: { id: string; userId: string; userEmail: string } }>(
    `/sessions/${encodeURIComponent(sessionId)}/revoke`,
    token,
    { method: "POST" }
  );
}

export function createDepartment(token: string, name: string) {
  return request<{ department: Department }>("/users/departments", token, {
    method: "POST",
    body: JSON.stringify({ name })
  });
}

export function createUser(
  token: string,
  payload: {
    email: string;
    displayName: string;
    departmentId?: string;
    institutionCategory?: string;
    role: string;
  }
) {
  return request<{ user: TenantUser; temporaryPassword?: string }>("/users", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateUser(
  token: string,
  userId: string,
  payload: Partial<{
    email: string;
    displayName: string;
    departmentId: string | null;
    institutionCategory: string;
    role: string;
    status: string;
  }>
) {
  return request<{ user: TenantUser }>(`/users/${encodeURIComponent(userId)}`, token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function resetTenantUserPassword(token: string, userId: string, password: string) {
  return request<{ message: string }>(`/users/${encodeURIComponent(userId)}/password-reset`, token, {
    method: "POST",
    body: JSON.stringify({ password })
  });
}

export function deactivateTenantUser(token: string, userId: string) {
  return request<{ user: TenantUser }>(`/users/${encodeURIComponent(userId)}`, token, {
    method: "DELETE"
  });
}

// GDPR/POPIA-style erasure - anonymizes the user's name/email and locks the
// account rather than deleting the row. See backend eraseUser() for why.
export function eraseTenantUser(token: string, userId: string) {
  return request<{ user: TenantUser }>(`/users/${encodeURIComponent(userId)}/erase`, token, {
    method: "POST"
  });
}

// Self-service data export (right of access / portability). Downloads a JSON
// file of everything CyberAw3h holds about the current account.
export function exportMyData(token: string) {
  return requestFile("/users/me/export", token);
}

export type Certificate = {
  id: string;
  programmeLabel: string;
  riskScoreAtIssue: number;
  departmentRankAtIssue: number;
  topNPerDepartment: number;
  riskThresholdUsed: number;
  createdAt: string;
  user?: { displayName: string; email: string };
  issuedBy?: { displayName: string } | null;
};

export function getMyCertificates(token: string) {
  return request<{ certificates: Certificate[] }>("/certificates/mine", token);
}

export function getTenantCertificates(token: string) {
  return request<{ certificates: Certificate[] }>("/certificates", token);
}

export function previewCertificateIssuance(
  token: string,
  payload: { programmeLabel: string; topNPerDepartment: number; riskThresholdPercent: number }
) {
  return request<{
    programmeLabel: string;
    topNPerDepartment: number;
    riskThresholdPercent: number;
    eligibleCount: number;
    newRecipientCount: number;
    alreadyIssuedCount: number;
    departmentCount: number;
  }>("/certificates/preview", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function issueCertificates(
  token: string,
  payload: { programmeLabel: string; topNPerDepartment: number; riskThresholdPercent: number }
) {
  return request<{
    programmeLabel: string;
    topNPerDepartment: number;
    riskThresholdPercent: number;
    eligibleCount: number;
    alreadyIssuedCount: number;
    issuedCount: number;
    emailFailures: Array<{ userId: string; email: string; reason: string }>;
  }>("/certificates/issue", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function downloadCertificate(token: string, certificateId: string) {
  return requestFile(`/certificates/${encodeURIComponent(certificateId)}/download`, token);
}

export function importUsers(token: string, fileName: string, rows: UserImportRow[]) {
  return request<{
    import: {
      id: string;
      totalRows: number;
      importedRows: number;
      failedRows: number;
    };
    errors: UserImportError[];
    credentials: UserImportCredential[];
  }>("/users/imports", token, {
    method: "POST",
    body: JSON.stringify({ fileName, rows })
  });
}

export function getUserImports(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 8;

  return request<{ imports: UserImportRecord[]; pagination: PaginationMeta }>(
    `/users/imports?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function getBaseline(token: string) {
  return request<{
    questions: BaselineQuestion[];
    alreadyCompleted: boolean;
    existingResult: BaselineExistingResult | null;
  }>("/assessments/baseline", token);
}

export function submitBaseline(token: string, answers: Record<string, string>) {
  return request<{
    overallRisk: number;
    recommendedTopics: string[];
    risks: RiskScore[];
    questionResults: BaselineQuestionResult[];
    correctCount: number;
    totalQuestions: number;
  }>(
    "/assessments/baseline/submissions",
    token,
    {
      method: "POST",
      body: JSON.stringify({ answers })
    }
  );
}

export function getRiskProfile(token: string) {
  return request<{ overallRisk: number | null; risks: RiskScore[] }>("/assessments/me/risk", token);
}

export function getComplianceReports(token: string) {
  return request<ComplianceReportsResponse>("/compliance/reports", token);
}

export function exportComplianceReport(token: string, reportId: string, format: ExportFormat = "csv") {
  return requestFile(`/compliance/reports/${encodeURIComponent(reportId)}/export/${format}`, token);
}

export function getAdaptiveFeed(token: string) {
  return request<AdaptiveFeed>("/analytics/me/adaptive-feed", token);
}

export function recordLearnerEvent(
  token: string,
  payload: {
    eventType: "CONTENT_STARTED" | "CONTENT_COMPLETED" | "AUDIO_BRIEFING_PLAYED";
    targetType?: string;
    targetId?: string;
    topic?: string;
    durationSeconds?: number;
    metadata?: Record<string, unknown>;
  }
) {
  return request<{ event: { id: string } }>("/analytics/me/events", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getFaqs(token: string) {
  return request<{ faqs: FaqEntry[] }>("/support/faqs", token);
}

export function submitFeedback(
  token: string,
  payload: {
    category: string;
    subject: string;
    message: string;
  }
) {
  return request<{ ticket: { id: string; status: string } }>("/support/feedback", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export type FeedbackTicket = {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "CLOSED";
  createdAt: string;
  updatedAt: string;
  user: { id: string; email: string; displayName: string | null } | null;
  tenant: { id: string; name: string; slug: string };
};

export function getAdminFeedback(
  token: string,
  options?: { status?: string; tenantId?: string }
) {
  const params = new URLSearchParams();
  if (options?.status) params.set("status", options.status);
  if (options?.tenantId) params.set("tenantId", options.tenantId);
  const qs = params.toString();
  return request<{ tickets: FeedbackTicket[] }>(
    `/support/admin/feedback${qs ? `?${qs}` : ""}`,
    token
  );
}

export function updateFeedbackStatus(
  token: string,
  ticketId: string,
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "CLOSED"
) {
  return request<{ ticket: FeedbackTicket }>(
    `/support/admin/feedback/${encodeURIComponent(ticketId)}`,
    token,
    { method: "PATCH", body: JSON.stringify({ status }) }
  );
}

export function getPhishingSimulations(token: string) {
  return request<{ simulations: PhishingSimulation[] }>("/phishing/simulations", token);
}

export function openPhishingSimulation(token: string, simulationId: string) {
  return request<{ attempt: SimulationAttemptRecord }>(
    `/phishing/simulations/${encodeURIComponent(simulationId)}/open`,
    token,
    { method: "POST" }
  );
}

export function submitPhishingSimulationEvent(
  token: string,
  payload: {
    simulationId: string;
    attemptId?: string;
    // An email scenario is answered with an action, the other formats with a choice.
    action?: "CLICKED_LINK" | "REPORTED" | "IGNORED" | "SUBMITTED_CREDENTIALS";
    choiceId?: string;
  }
) {
  return request<{
    recommendation: string;
    attempt: SimulationAttemptRecord;
    event: SimulationEventRecord;
    risk: RiskScore;
    choice: {
      id: string;
      safe: boolean;
      takeaway: string;
      options: Array<{ id: string; label: string; safe: boolean; explain: string }>;
    } | null;
  }>("/phishing/simulations/events", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getAdminSimulationTemplates(token: string) {
  return request<{ templates: SimulationTemplateRecord[] }>("/phishing/admin/templates", token);
}

export function createAdminSimulationTemplate(
  token: string,
  payload: {
    title: string;
    topic: string;
    difficulty: string;
    scenario: string;
    reason: string;
    riskTags: string;
    status: string;
  }
) {
  return request<{ template: SimulationTemplateRecord }>("/phishing/admin/templates", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateAdminSimulationTemplate(
  token: string,
  templateId: string,
  payload: {
    title: string;
    topic: string;
    difficulty: string;
    scenario: string;
    reason: string;
    riskTags: string;
    status: string;
  }
) {
  return request<{ template: SimulationTemplateRecord }>(`/phishing/admin/templates/${templateId}`, token, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function getPlatformModules(token: string) {
  return request<{ modules: PlatformContentModule[] }>("/content/platform/modules", token);
}

export function createPlatformModule(
  token: string,
  payload: {
    title: string;
    topic: string;
    summary: string;
    contentType: string;
    difficulty: string;
    estimatedMinutes?: number;
    targetCategories: string[];
    riskTags: string[];
    sourceName: string;
    sourceUrl?: string;
    status: string;
  }
) {
  return request<{ module: PlatformContentModule; notificationCount?: number }>("/content/platform/modules", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export type LearnVideo = {
  id: string;
  title: string;
  topic: string;
  summary: string | null;
  videoUrl: string;
  difficulty: string;
  estimatedMinutes: number | null;
  learnFolderId: string | null;
  topicKey?: CoreTopicKey | null;
  recommended: boolean;
  riskScore: number | null;
};

export type LearnResource = {
  id: string;
  kind: "PDF" | "SLIDES" | "LINK";
  title: string;
  description: string | null;
  url: string;
  fileName: string | null;
  fileSize: number | null;
};

export type LearnFolderGroup = {
  id: string;
  name: string;
  description: string | null;
  topicKey?: CoreTopicKey | null;
  recommended: boolean;
  videos: LearnVideo[];
  resources: LearnResource[];
};

// One entry per core topic, even when its folder has no lessons yet.
export type LearnTopicSummary = {
  key: CoreTopicKey;
  label: string;
  description: string;
  folderId: string | null;
  lessonCount: number;
};

export type LearnLibrary = { folders: LearnFolderGroup[]; ungrouped: LearnVideo[]; topics?: LearnTopicSummary[] };

export function getLearnLibrary(token: string) {
  return request<LearnLibrary>("/training/learn", token);
}

// ---- Guided learner journey: baseline > quiz > game > simulation ----

export type JourneyStageId = "baseline" | "elearning" | "quiz" | "game" | "simulation";
export type JourneyStageStatus = "done" | "in_progress" | "not_started" | "unavailable";

export type JourneyStage = {
  id: JourneyStageId;
  label: string;
  status: JourneyStageStatus;
  path: string;
  detail: string;
  reviewTopicKeys: CoreTopicKey[];
};

export type JourneyTopic = {
  key: CoreTopicKey;
  label: string;
  description: string;
  riskScore: number | null;
  needsWork: boolean;
  weakInStages: JourneyStageId[];
  learnPath: string;
};

export type Journey = {
  stages: JourneyStage[];
  nextStage: JourneyStageId | null;
  skippedStages: JourneyStageId[];
  topics: JourneyTopic[];
  recommendedTopicKey: CoreTopicKey | null;
  completed: boolean;
};

export function getJourney(token: string) {
  return request<Journey>("/journey", token);
}

// Admin: which core topics have published content and an active campaign.
export type TopicCoverage = {
  key: CoreTopicKey;
  label: string;
  status: "covered" | "ready" | "missing";
  publishedModules: number;
  activeCampaigns: number;
  assignedLearners: number;
};

export function getTopicCoverage(token: string) {
  return request<{ topics: TopicCoverage[] }>("/journey/coverage", token);
}

// ---- Platform owner: Learn library folders ----

export type LearnFolderVideo = {
  id: string;
  title: string;
  topic: string;
  summary: string | null;
  videoUrl: string | null;
  status: string;
  learnFolderId: string | null;
};

export type LearnFolderAdmin = {
  id: string;
  name: string;
  description: string | null;
  modules: LearnFolderVideo[];
  resources: LearnResource[];
};

export function getLearnFoldersAdmin(token: string) {
  return request<{ folders: LearnFolderAdmin[]; unfiled: LearnFolderVideo[] }>(
    "/content/platform/learn-folders",
    token
  );
}

export function createLearnFolder(token: string, payload: { name: string; description?: string }) {
  return request<{ folder: LearnFolderAdmin }>("/content/platform/learn-folders", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateLearnFolder(
  token: string,
  folderId: string,
  payload: { name?: string; description?: string }
) {
  return request<{ folder: Omit<LearnFolderAdmin, "modules"> }>(
    `/content/platform/learn-folders/${encodeURIComponent(folderId)}`,
    token,
    { method: "PATCH", body: JSON.stringify(payload) }
  );
}

export function deleteLearnFolder(token: string, folderId: string) {
  return request<{ ok: true }>(`/content/platform/learn-folders/${encodeURIComponent(folderId)}`, token, {
    method: "DELETE"
  });
}

export function addVideoToLearnFolder(
  token: string,
  folderId: string,
  fields: { title: string; topic?: string; summary?: string },
  file: File,
  onProgress?: (percent: number) => void
) {
  const formData = new FormData();
  formData.append("title", fields.title);
  if (fields.topic?.trim()) formData.append("topic", fields.topic.trim());
  if (fields.summary?.trim()) formData.append("summary", fields.summary.trim());
  formData.append("video", file);
  return uploadWithProgress<{ module: LearnFolderVideo }>(
    `/content/platform/learn-folders/${encodeURIComponent(folderId)}/videos`,
    token,
    formData,
    onProgress
  );
}

export const LEARN_RESOURCE_MAX_BYTES = 50 * 1024 * 1024;
export const LEARN_RESOURCE_EXTENSIONS = [".pdf", ".ppt", ".pptx"];

export function addLinkToLearnFolder(
  token: string,
  folderId: string,
  payload: { title: string; url: string; description?: string }
) {
  return request<{ resource: LearnResource }>(
    `/content/platform/learn-folders/${encodeURIComponent(folderId)}/resources/link`,
    token,
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function addFileToLearnFolder(
  token: string,
  folderId: string,
  fields: { title: string; description?: string },
  file: File,
  onProgress?: (percent: number) => void
) {
  const formData = new FormData();
  formData.append("title", fields.title);
  if (fields.description?.trim()) formData.append("description", fields.description.trim());
  formData.append("file", file);
  return uploadWithProgress<{ resource: LearnResource }>(
    `/content/platform/learn-folders/${encodeURIComponent(folderId)}/resources/file`,
    token,
    formData,
    onProgress
  );
}

export function deleteLearnResource(token: string, folderId: string, resourceId: string) {
  return request<{ ok: true }>(
    `/content/platform/learn-folders/${encodeURIComponent(folderId)}/resources/${encodeURIComponent(resourceId)}`,
    token,
    { method: "DELETE" }
  );
}

export function moveModuleToLearnFolder(token: string, moduleId: string, folderId: string | null) {
  return request<{ module: LearnFolderVideo }>(
    `/content/platform/modules/${encodeURIComponent(moduleId)}/folder`,
    token,
    { method: "PATCH", body: JSON.stringify({ folderId }) }
  );
}

export const MODULE_VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const MODULE_VIDEO_ACCEPTED_TYPES = ["video/mp4", "video/webm"];

export function uploadPlatformModuleVideo(
  token: string,
  moduleId: string,
  file: File,
  onProgress?: (percent: number) => void
) {
  const formData = new FormData();
  formData.append("video", file);
  return uploadWithProgress<{ module: PlatformContentModule }>(
    `/content/platform/modules/${encodeURIComponent(moduleId)}/video`,
    token,
    formData,
    onProgress
  );
}

export function removePlatformModuleVideo(token: string, moduleId: string) {
  return request<{ module: PlatformContentModule }>(
    `/content/platform/modules/${encodeURIComponent(moduleId)}/video`,
    token,
    { method: "DELETE" }
  );
}

export function getCyberModStoreModules(token: string) {
  return request<{ modules: CyberModStoreModule[] }>("/content/cybermodstore/modules", token);
}

export function getTenantContentModules(token: string) {
  return request<{ modules: PlatformContentModule[] }>("/content/modules", token);
}

export function extractCyberModStoreModule(token: string, moduleId: string) {
  return request<{ module: PlatformContentModule; alreadyExtracted: boolean }>(
    `/content/cybermodstore/modules/${moduleId}/extract`,
    token,
    { method: "POST" }
  );
}

export function createTenantContentModule(
  token: string,
  payload: {
    title: string;
    topic: string;
    summary: string;
    contentType?: string;
    difficulty: string;
    estimatedMinutes?: number;
    targetCategories: string[];
    riskTags: string[];
  }
) {
  return request<{ module: PlatformContentModule }>("/content/modules", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateTenantContentModule(
  token: string,
  moduleId: string,
  payload: {
    title: string;
    topic: string;
    summary: string;
    difficulty: string;
    estimatedMinutes?: number;
    targetCategories: string[];
    riskTags: string[];
    status: string;
  }
) {
  return request<{ module: PlatformContentModule }>(`/content/modules/${moduleId}`, token, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
}

export function getModuleQuizQuestions(token: string, moduleId: string) {
  return request<{ questions: ContentQuizQuestion[] }>(
    `/content/modules/${moduleId}/quiz-questions`,
    token
  );
}

export function saveModuleQuizQuestions(
  token: string,
  moduleId: string,
  payload: {
    questions: Array<{
      topic: string;
      riskTag: string;
      prompt: string;
      options: Array<{
        id: string;
        text: string;
      }>;
      correctOptionId: string;
      explanation: string;
    }>;
  }
) {
  return request<{ questions: ContentQuizQuestion[] }>(
    `/content/modules/${moduleId}/quiz-questions`,
    token,
    {
      method: "PUT",
      body: JSON.stringify(payload)
    }
  );
}

export function getAiDrafts(token: string) {
  return request<{ drafts: AiDraft[] }>("/content/ai-drafts", token);
}

export function createModuleFromText(
  token: string,
  payload: {
    rawText: string;
    topicHint?: string;
  }
) {
  return request<{ module: PlatformContentModule; questionCount: number }>(`/content/ai-ingest`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function createAiTailoringDraft(
  token: string,
  moduleId: string,
  payload: {
    prompt: string;
    tenantRequirements: string;
  }
) {
  return request<{ draft: AiDraft }>(`/content/modules/${moduleId}/ai-tailoring-drafts`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function createAiQuizDraft(
  token: string,
  moduleId: string,
  payload: {
    prompt?: string;
    weakTopics: string[];
    questionCount: number;
  }
) {
  return request<{ draft: AiDraft }>(`/content/modules/${moduleId}/ai-quiz-drafts`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function createAiSimulationDraft(
  token: string,
  moduleId: string,
  payload: {
    prompt?: string;
    scenarioType: string;
    difficulty: string;
  }
) {
  return request<{ draft: AiDraft }>(`/content/modules/${moduleId}/ai-simulation-drafts`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function reviewAiDraft(
  token: string,
  draftId: string,
  payload: {
    status: "APPROVED" | "REJECTED";
    reviewNotes?: string;
  }
) {
  return request<{ draft: AiDraft; simulationTemplate: SimulationTemplateRecord | null }>(
    `/content/ai-drafts/${draftId}/review`,
    token,
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
}

export function getCampaignWorkspace(token: string) {
  return request<{
    campaigns: Campaign[];
    contentModules: PlatformContentModule[];
    departments: Department[];
    audienceUsers: CampaignAudienceUser[];
    simulationTemplates: SimulationTemplateRecord[];
    simulationAttempts: SimulationCampaignAttempt[];
  }>("/campaigns", token);
}

export function getCampaignDetail(token: string, campaignId: string) {
  return request<CampaignDetailResponse>(`/campaigns/${encodeURIComponent(campaignId)}`, token);
}

export function createCampaign(
  token: string,
  payload: {
    name: string;
    description: string;
    contentModuleId: string;
    status: string;
    startDate?: string;
    dueDate?: string;
    audienceDepartmentId?: string;
    audienceRole?: string;
    audienceCategory?: string;
  }
) {
  return request<{ campaign: Campaign; assignedUsers: number; notificationCount: number }>("/campaigns", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function sendCampaignReminders(
  token: string,
  campaignId: string,
  payload: {
    assignmentIds?: string[];
    message?: string;
  } = {}
) {
  return request<{ remindedUsers: number; notificationCount: number }>(
    `/campaigns/${encodeURIComponent(campaignId)}/reminders`,
    token,
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
}

export function markCampaignComplete(token: string, campaignId: string) {
  return request<{ campaign: Campaign; summary: CampaignEvidenceSummary }>(
    `/campaigns/${encodeURIComponent(campaignId)}/complete`,
    token,
    { method: "POST" }
  );
}

export function exportCampaignEvidence(token: string, campaignId: string) {
  return requestFile(`/campaigns/${encodeURIComponent(campaignId)}/evidence.csv`, token);
}

export function createSimulationCampaign(
  token: string,
  payload: {
    name: string;
    templateIds: string[];
    dueDate?: string;
    spreadDays?: number;
    audienceDepartmentId?: string;
    audienceRole?: string;
    audienceCategory?: string;
  }
) {
  return request<{
    pushId: string;
    template: SimulationTemplateRecord;
    assignedUsers: number;
    attemptsCreated: number;
    notificationCount: number;
  }>("/campaigns/simulations", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getRemediationStatus(token: string) {
  return request<RemediationStatus>("/phishing/remediation-status", token);
}

export function listSimulationPushes(token: string) {
  return request<{ pushes: SimulationPush[] }>("/campaigns/simulation-pushes", token);
}

export function getRiskNarrative(token: string) {
  return request<{ narrative: string | null; available: boolean }>("/ai/risk-narrative", token);
}

export function generateUserRiskNarrative(token: string, userId: string) {
  return request<{ narrative: string | null; available: boolean }>(`/ai/user-narrative/${userId}`, token);
}

export function generateCampaignReport(token: string, campaignId: string) {
  return request<{ report: string | null; available: boolean }>(`/ai/campaign-report/${campaignId}`, token, {
    method: "POST"
  });
}

export function getMyTrainingAssignments(token: string) {
  return request<{ assignments: TrainingAssignment[] }>("/training/me", token);
}

export function completeTrainingAssignment(token: string, assignmentId: string) {
  return request<{ assignment: TrainingAssignment }>(
    `/training/assignments/${assignmentId}/complete`,
    token,
    { method: "POST" }
  );
}

export function getAssignmentQuiz(token: string, assignmentId: string) {
  return request<{
    assignment: TrainingAssignment;
    attempts: QuizAttempt[];
    contentViewed: boolean;
    questions: QuizQuestion[];
    passScore: number;
  }>(`/training/assignments/${assignmentId}/quiz`, token);
}

export function markAssignmentContentViewed(token: string, assignmentId: string) {
  return request<{
    assignment: TrainingAssignment;
    questions: QuizQuestion[];
    passScore: number;
  }>(`/training/assignments/${assignmentId}/content-viewed`, token, { method: "POST" });
}

export function submitAssignmentQuiz(
  token: string,
  assignmentId: string,
  answers: Record<string, string>,
  options: { durationSeconds?: number } = {}
) {
  return request<{ assignment: TrainingAssignment; attempt: QuizAttempt; result: QuizResult }>(
    `/training/assignments/${assignmentId}/quiz-attempts`,
    token,
    {
      method: "POST",
      body: JSON.stringify({ answers, ...options })
    }
  );
}

export function getGameProfile(token: string) {
  return request<{ profile: GameProfile }>("/game/profile", token);
}

export function getGameStages(token: string) {
  return request<{ stages: GameStage[] }>("/game/stages", token);
}

export function getGameLeaderboard(
  token: string,
  params: { scope: GameLeaderboardScope; period: GameLeaderboardPeriod }
) {
  const query = new URLSearchParams(params);
  return request<{ leaderboard: GameLeaderboard }>(`/game/leaderboard?${query.toString()}`, token);
}

export function startGameSession(token: string, stageId: string) {
  return request<{ session: GameSession; stage: GameStage; chipState: GameChipState; seed: string }>(
    "/game/session/start",
    token,
    {
      method: "POST",
      body: JSON.stringify({ stageId })
    }
  );
}

export function completeGameSession(
  token: string,
  payload: {
    sessionId: string;
    outcome: "PASSED" | "FAILED" | "ABANDONED";
    clientScore: number;
    movesUsed: number;
    timeTaken: number;
    boostersUsed?: string[];
    mistakes?: Record<string, unknown>[];
    telemetryEvents?: Record<string, unknown>[];
  }
) {
  return request<{
    session: GameSession;
    chipState: GameChipState;
    coachingFeedback: GameCoachingFeedback;
    alreadyCompleted: boolean;
  }>(
    "/game/session/complete",
    token,
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
}

export type SsoCheckResult =
  | { type: "not_found" }
  | { type: "password"; tenantName: string; branding: TenantBranding | null }
  | { type: "microsoft"; tenantName: string; branding: TenantBranding | null; authUrl: string; state: string };

type TenantBranding = {
  productName: string;
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
};

export async function checkSsoProvider(institutionId: string, email: string): Promise<SsoCheckResult> {
  const response = await fetch(`${API_BASE}/auth/sso/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ institutionId, email })
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message ?? "SSO check failed.");
  }

  return response.json() as Promise<SsoCheckResult>;
}

export type SsoConfig = {
  azureTenantId: string;
  enabled: boolean;
  provider: string;
};

export async function getSsoConfig(token: string) {
  return request<{ config: SsoConfig | null }>("/auth/sso/config", token);
}

export async function updateSsoConfig(token: string, config: { enabled: boolean }) {
  return request<{ config: SsoConfig }>("/auth/sso/config", token, {
    method: "PUT",
    body: JSON.stringify(config)
  });
}

export async function getMicrosoftAdminConsentUrl(token: string) {
  return request<{ url: string }>("/auth/sso/microsoft/admin-consent-url", token);
}

export type EmailDelivery = {
  id: string;
  tenantId: string | null;
  toEmail: string;
  subject: string;
  template: string;
  status: "SENT" | "FAILED" | "SKIPPED_DISABLED" | "SKIPPED_NOT_CONFIGURED";
  sentAt: string | null;
  errorDetail: string | null;
  createdAt: string;
};

export type AnnouncementAudience = "all" | "admins" | "learners";

export type AnnouncementResult = {
  audience: AnnouncementAudience;
  recipientCount: number;
  sentCount: number;
};

export type DigestResult = {
  recipientCount: number;
  sentCount: number;
  stats: {
    activeCampaigns: number;
    completedThisWeek: number;
    overdueAssignments: number;
  };
};

export function getEmailDeliveries(token: string, pagination: { page?: number; pageSize?: number } = {}) {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? 50;

  return request<{ deliveries: EmailDelivery[]; pagination: PaginationMeta }>(
    `/communications/deliveries?page=${page}&pageSize=${pageSize}`,
    token
  );
}

export function sendAnnouncement(
  token: string,
  input: {
    subject: string;
    heading: string;
    body: string;
    ctaLabel?: string;
    ctaUrl?: string;
    audience: AnnouncementAudience;
  }
) {
  return request<{ result: AnnouncementResult }>("/communications/announce", token, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function sendWeeklyDigest(token: string) {
  return request<{ result: DigestResult }>("/communications/digest", token, { method: "POST" });
}

export async function getThreatFeedControls(token: string) {
  return request<{ controls: { enabled: boolean; preferredTopics: string[] } }>("/threats/controls", token);
}

export async function updateThreatFeedControls(
  token: string,
  controls: { enabled: boolean; preferredTopics: string[] }
) {
  return request<{ controls: { enabled: boolean; preferredTopics: string[] }; message: string }>(
    "/threats/controls",
    token,
    { method: "POST", body: JSON.stringify(controls) }
  );
}

export type SignupOrganizationInput = {
  organizationName: string;
  workspaceId: string;
  adminName: string;
  adminEmail: string;
  confirmedAuthority: boolean;
};

export function signupOrganization(payload: SignupOrganizationInput) {
  return request<{
    workspaceId: string;
    organizationName: string;
    adminEmail: string;
    trialEndsAt: string;
    emailSent: boolean;
  }>("/signup", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
