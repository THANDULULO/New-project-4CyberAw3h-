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

export type CampaignAssignment = {
  id: string;
  assignedAt: string;
  completedAt: string | null;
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
    correctOptionId: string;
    isCorrect: boolean;
    explanation: string;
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
  best: {
    stars: number;
    score: number;
  };
  unlocked: boolean;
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
  completedAt: string | null;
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

async function request<T>(path: string, token?: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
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

export function getAiDrafts(token: string) {
  return request<{ drafts: AiDraft[] }>("/content/ai-drafts", token);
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

export function getCampaignWorkspace(token: string) {
  return request<{
    campaigns: Campaign[];
    contentModules: PlatformContentModule[];
    departments: Department[];
  }>("/campaigns", token);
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
  return request<{ campaign: Campaign; assignedUsers: number }>("/campaigns", token, {
    method: "POST",
    body: JSON.stringify(payload)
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
    questions: QuizQuestion[];
    passScore: number;
  }>(`/training/assignments/${assignmentId}/quiz`, token);
}

export function submitAssignmentQuiz(
  token: string,
  assignmentId: string,
  answers: Record<string, string>
) {
  return request<{ assignment: TrainingAssignment; attempt: QuizAttempt; result: QuizResult }>(
    `/training/assignments/${assignmentId}/quiz-attempts`,
    token,
    {
      method: "POST",
      body: JSON.stringify({ answers })
    }
  );
}

export function getGameProfile(token: string) {
  return request<{ profile: GameProfile }>("/game/profile", token);
}

export function getGameStages(token: string) {
  return request<{ stages: GameStage[] }>("/game/stages", token);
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
  }
) {
  return request<{ session: GameSession; chipState: GameChipState; alreadyCompleted: boolean }>(
    "/game/session/complete",
    token,
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
}
