const API_BASE = "/api";

export type LoginResponse = {
  accessToken: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    department: string | null;
    institutionCategory: string;
    roles: string[];
    defaultRoute: string;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    branding: {
      productName: string;
      primaryColor: string;
      accentColor: string;
    } | null;
  };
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
  department: Department | null;
  roles: string[];
  averageRisk: number | null;
};

export type BaselineQuestion = {
  id: string;
  topic: string;
  prompt: string;
};

export type RiskScore = {
  id: string;
  topic: string;
  score: number;
  reason: string | null;
};

export type PlatformContentModule = {
  id: string;
  title: string;
  topic: string;
  summary: string | null;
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

export type UserImportRow = {
  email: string;
  displayName: string;
  departmentName?: string;
  institutionCategory?: string;
  role?: string;
  password?: string;
};

export type CampaignAssignment = {
  id: string;
  assignedAt: string;
  completedAt: string | null;
  user: {
    id: string;
    displayName: string;
    email: string;
    department: { name: string } | null;
  };
};

export type Campaign = {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  audienceRole?: string | null;
  audienceCategory?: string | null;
  contentModule?: PlatformContentModule | null;
  assignedUsers: number;
  completedUsers: number;
  completionRate: number;
  assignments: CampaignAssignment[];
};

export type TenantSettings = {
  id: string;
  name: string;
  slug: string;
  isPilot: boolean;
  maxCyberChips: number;
  cyberChipRegenMinutes: number;
  branding: {
    productName: string;
    primaryColor: string;
    accentColor: string;
  } | null;
};

export type PlatformTenant = TenantSettings & {
  _count: {
    users: number;
    departments: number;
    campaigns: number;
    modules: number;
  };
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
  };
  highRiskTopics: RiskScore[];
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

export type AdaptiveRecommendation = {
  id: string;
  title: string;
  reason: string;
  source: string;
  priority: string;
  topic: string;
};

export type ThreatFeedItem = {
  id: string;
  title: string;
  topic: string;
  severity: string;
  trainingNudge: string;
};

export type AdaptiveFeed = {
  profile: {
    overallRisk: number | null;
    cyberChips: number;
    maxCyberChips: number;
    xp: number;
    department: string | null;
    highestRisk: RiskScore | null;
  };
  recommendations: AdaptiveRecommendation[];
  recommendedModules: PlatformContentModule[];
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

export type PhishingSimulation = {
  id: string;
  title: string;
  topic: string;
  difficulty: string;
  status: string;
  reason: string;
};

export type GameStageResponse = {
  stage: {
    title: string;
    topic: string;
    difficulty: string;
    xpReward: number;
    chipCostOnFail: number;
    objectives: string[];
  };
  user: {
    cyberChips: number;
    maxCyberChips: number;
    xp: number;
  };
};

export type AiDraft = {
  id: string;
  status: string;
  prompt: string;
  output: {
    title?: string;
    audience?: string;
    riskContext?: string;
  };
  module: PlatformContentModule | null;
};

export type GameStage = {
  id: string;
  title: string;
  world: string;
  topic: string;
  levelNumber: number;
  difficulty: string;
  objectives?: unknown[];
  maxMoves?: number | null;
  xpReward: number;
  chipCostOnFail: number;
};

export type TrainingAssignment = {
  id: string;
  assignedAt: string;
  completedAt: string | null;
  campaign: Campaign & {
    contentModule: PlatformContentModule;
  };
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  topic?: string;
  riskTag?: string;
  explanation?: string;
};

export type QuizAttempt = {
  id: string;
  score: number;
  passed: boolean;
  answers: Record<string, string>;
  topicBreakdown?: Record<string, unknown>;
  weakTopics?: string[];
  createdAt: string;
};

export type QuizResult = {
  score: number;
  passed: boolean;
  weakTopics: string[];
  topicBreakdown: Record<string, unknown>;
  questions: Array<{
    id: string;
    prompt: string;
    explanation: string;
    isCorrect: boolean;
  }>;
};

export type PhishingTemplate = {
  id: string;
  title: string;
  topic: string;
  difficulty: string;
  lureType: string;
  redFlags: string[];
};

async function request<T>(path: string, token?: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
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
    throw new Error(body.message ?? "CyberAw3h request failed.");
  }

  return response.json() as Promise<T>;
}

export function login(payload: { tenantSlug: string; email: string; password: string }) {
  return request<LoginResponse>("/auth/login", undefined, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getDashboard(token: string) {
  return request<{ metrics: DashboardMetrics }>("/analytics/dashboard", token);
}

export function getPeople(token: string) {
  return request<{ departments: Department[]; users: TenantUser[] }>("/users", token);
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
    password: string;
  }
) {
  return request<{ user: TenantUser }>("/users", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getBaseline(token: string) {
  return request<{ questions: BaselineQuestion[] }>("/assessments/baseline", token);
}

export function submitBaseline(token: string, answers: Record<string, number>) {
  return request<{ overallRisk: number; recommendedTopics: string[]; risks: RiskScore[] }>(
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
  return request<{ module: PlatformContentModule }>("/content/platform/modules", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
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

export function updateUser(
  token: string,
  userId: string,
  payload: {
    displayName?: string;
    departmentId?: string | null;
    institutionCategory?: string;
    role?: string;
    status?: string;
  }
) {
  return request<{ user: TenantUser }>(`/users/${userId}`, token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function resetUserPassword(token: string, userId: string, password: string) {
  return request<{ user: { id: string; email: string; status: string } }>(
    `/users/${userId}/reset-password`,
    token,
    {
      method: "POST",
      body: JSON.stringify({ password })
    }
  );
}

export function importUsers(token: string, rows: UserImportRow[]) {
  return request<{ import: { importedRows: number; failedRows: number }; errors: Array<{ email: string; reason: string }> }>(
    "/users/imports",
    token,
    {
      method: "POST",
      body: JSON.stringify({ fileName: "manual-ui-import.csv", rows })
    }
  );
}

export function getCampaigns(token: string) {
  return request<{ campaigns: Campaign[] }>("/campaigns", token);
}

export function createCampaign(
  token: string,
  payload: {
    name: string;
    status: string;
    startDate?: string | null;
    dueDate?: string | null;
    userIds?: string[];
    description?: string;
    contentModuleId?: string;
    audienceDepartmentId?: string;
    audienceRole?: string;
    audienceCategory?: string;
  }
) {
  const body = {
    ...payload,
    userIds: payload.userIds ?? []
  };

  return request<{ campaign: Campaign; assignedUsers?: number }>("/campaigns", token, {
    method: "POST",
    body: JSON.stringify(body)
  });
}

export async function getCampaignWorkspace(token: string) {
  const [campaigns, contentModules, people] = await Promise.all([
    getCampaigns(token),
    getTenantContentModules(token),
    getPeople(token)
  ]);

  return {
    campaigns: campaigns.campaigns,
    contentModules: contentModules.modules,
    departments: people.departments
  };
}

export function getTenantSettings(token: string) {
  return request<{ tenant: TenantSettings }>("/tenants/current/settings", token);
}

export function updateTenantSettings(
  token: string,
  payload: {
    name?: string;
    productName?: string;
    primaryColor?: string;
    accentColor?: string;
    maxCyberChips?: number;
    cyberChipRegenMinutes?: number;
  }
) {
  return request<{ tenant: TenantSettings }>("/tenants/current/settings", token, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export function getComplianceReports(token: string) {
  return request<ComplianceReportsResponse>("/compliance/reports", token);
}

export async function downloadCampaignCompletionCsv(token: string) {
  const response = await fetch(`${API_BASE}/compliance/reports/campaign-completion.csv`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    throw new Error("Could not download campaign completion evidence.");
  }

  return response.blob();
}

export async function downloadReportFile(token: string, path: string) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    throw new Error("Could not download report evidence.");
  }

  return response.blob();
}

export function getPlatformTenants(token: string) {
  return request<{ tenants: PlatformTenant[] }>("/tenants", token);
}

export function getAdaptiveFeed(token: string) {
  return request<AdaptiveFeed>("/analytics/me/adaptive-feed", token);
}

export function getPhishingSimulations(token: string) {
  return request<{ simulations: PhishingSimulation[] }>("/phishing/simulations", token);
}

export function submitPhishingSimulationEvent(
  token: string,
  payload: {
    simulationId: string;
    action: "CLICKED_LINK" | "REPORTED" | "IGNORED" | "SUBMITTED_CREDENTIALS";
  }
) {
  return request<{ recommendation: string; risk: RiskScore }>("/phishing/simulations/events", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getNextGameStage(token: string) {
  return request<GameStageResponse>("/game/next-stage", token);
}

export function submitGameOutcome(
  token: string,
  payload: {
    topic: string;
    stageTitle: string;
    outcome: "PASSED" | "FAILED" | "ABANDONED";
    score: number;
    stars: number;
    mistakes: string[];
  }
) {
  return request<{ cyberChips: number; xp: number; risk: RiskScore }>("/game/outcomes", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function createAiTailoringDraft(
  token: string,
  moduleId: string,
  payload: {
    audience: string;
    riskContext: string;
    tone: string;
  }
) {
  return request<{ draft: { id: string; status: string } }>(`/content/modules/${moduleId}/ai-drafts`, token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getAiDrafts(token: string) {
  return request<{ drafts: AiDraft[] }>("/content/ai-drafts", token);
}

export function reviewAiDraft(token: string, draftId: string, status: "APPROVED" | "REJECTED") {
  return request<{ draft: AiDraft; approvedModule: PlatformContentModule | null }>(
    `/content/ai-drafts/${draftId}/review`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({ status })
    }
  );
}

export function getGameStages(token: string) {
  return request<{ stages: GameStage[] }>("/game/stages", token);
}

export function createGameStage(
  token: string,
  payload: {
    title: string;
    world: string;
    topic: string;
    levelNumber: number;
    difficulty: string;
    objectives: string[];
    xpReward: number;
  }
) {
  return request<{ stage: GameStage }>("/game/stages", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getPhishingTemplates(token: string) {
  return request<{ templates: PhishingTemplate[] }>("/phishing/templates", token);
}

export function createPhishingTemplate(
  token: string,
  payload: {
    title: string;
    topic: string;
    difficulty: string;
    lureType: string;
    redFlags: string[];
  }
) {
  return request<{ template: PhishingTemplate }>("/phishing/templates", token, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function refreshSession() {
  return request<LoginResponse>("/auth/refresh", undefined, { method: "POST" });
}

export function getMyTrainingAssignments(token: string) {
  return request<{ assignments: TrainingAssignment[] }>("/training/me", token);
}

export function completeTrainingAssignment(token: string, assignmentId: string) {
  return request<{ assignment: TrainingAssignment }>(`/training/assignments/${assignmentId}/complete`, token, {
    method: "POST"
  });
}

export function getAssignmentQuiz(token: string, assignmentId: string) {
  return request<{
    assignment: TrainingAssignment;
    attempts: QuizAttempt[];
    questions: QuizQuestion[];
    passScore: number;
  }>(`/training/assignments/${assignmentId}/quiz`, token);
}

export function submitAssignmentQuiz(token: string, assignmentId: string, answers: Record<string, string>) {
  return request<{ assignment: TrainingAssignment; attempt: QuizAttempt; result: QuizResult }>(
    `/training/assignments/${assignmentId}/quiz-attempts`,
    token,
    {
      method: "POST",
      body: JSON.stringify({ answers })
    }
  );
}
