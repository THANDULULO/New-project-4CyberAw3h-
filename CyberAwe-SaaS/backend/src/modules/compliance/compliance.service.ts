import { prisma } from "../../config/prisma.js";
import { calculateEngagementScore, calculateReadinessScore, calculateReportResponseRate } from "../analytics/readiness.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";

// Shared by the /reports dashboard view and the executive-summary export - both
// previously ran their own near-identical ~150-line copy of this query bundle
// and its aggregation. Kept as one function so the two views can never drift out
// of sync with each other.
export async function getComplianceOverview(tenantId: string) {
  const [
    userCount,
    departmentRecords,
    campaignCount,
    assignmentCount,
    completedAssignmentCount,
    riskScores,
    assessmentResults,
    quizAttempts,
    gameSessions,
    simulationEvents,
    learningEventCount,
    assignmentEvidence
  ] = await Promise.all([
    prisma.user.count({ where: { tenantId } }),
    prisma.department.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { users: true }
        }
      }
    }),
    prisma.campaign.count({ where: { tenantId } }),
    prisma.campaignAssignment.count({ where: { tenantId } }),
    prisma.campaignAssignment.count({ where: { tenantId, completedAt: { not: null } } }),
    prisma.riskScore.findMany({
      where: { tenantId },
      orderBy: { score: "desc" },
      include: {
        user: {
          select: {
            departmentId: true,
            department: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    }),
    prisma.assessmentResult.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 250
    }),
    prisma.quizAttempt.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 250
    }),
    prisma.gameSession.findMany({
      where: { tenantId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: 250
    }),
    prisma.simulationEvent.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 250
    }),
    prisma.learningEvent.count({ where: { tenantId } }),
    // Unbounded on purpose: this feeds both the department-coverage rollup and
    // the campaign-completion export, and a compliance evidence pack that
    // silently drops assignments past an arbitrary cap would be a worse defect
    // than the query being expensive. Tenant-scoped + indexed on (tenantId,
    // assignedAt) per the schema, which keeps this a straightforward indexed
    // scan rather than a full-table scan even as it grows.
    prisma.campaignAssignment.findMany({
      where: { tenantId },
      orderBy: { assignedAt: "desc" },
      include: {
        campaign: {
          include: {
            contentModule: true
          }
        },
        quizAttempts: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        user: {
          select: {
            id: true,
            departmentId: true,
            department: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    })
  ]);

  const completionRate = assignmentCount === 0 ? 0 : Math.round((completedAssignmentCount / assignmentCount) * 100);
  const riskProfile = buildAdaptiveRiskProfile({
    riskScores,
    assessmentResults,
    quizAttempts,
    gameSessions,
    simulationEvents
  });
  const trainingEvidence = buildTrainingEvidence({
    assignments: assignmentEvidence,
    assignmentCount,
    completedAssignmentCount
  });
  const departmentCoverage = buildDepartmentCoverage({
    departments: departmentRecords,
    assignments: assignmentEvidence,
    riskScores
  });
  const riskReductionTrend = buildComplianceRiskTrend({ assessmentResults, quizAttempts, gameSessions });
  const firstTrendPoint = riskReductionTrend.find((point) => point.riskScore !== null);
  const lastTrendPoint = [...riskReductionTrend].reverse().find((point) => point.riskScore !== null);
  const riskReduction =
    firstTrendPoint?.riskScore !== null && lastTrendPoint?.riskScore !== null
      ? Math.max(0, Math.round((firstTrendPoint?.riskScore ?? 0) - (lastTrendPoint?.riskScore ?? 0)))
      : 0;
  // Same definition as the dashboard (see analytics/readiness.ts): only measured behaviour counts, and
  // the number of departments configured is not evidence of readiness.
  const readinessScore = calculateReadinessScore({
    completionRate: assignmentCount === 0 ? null : completionRate,
    averageRisk: riskProfile.signalCount === 0 ? null : riskProfile.overallRisk,
    reportResponseRate: calculateReportResponseRate(simulationEvents),
    engagementScore: calculateEngagementScore({
      people: userCount,
      quizAttempts: quizAttempts.length,
      gameSessions: gameSessions.length,
      assessments: assessmentResults.length
    })
  });

  return {
    userCount,
    departmentRecords,
    campaignCount,
    assignmentCount,
    completedAssignmentCount,
    riskScores,
    assessmentResults,
    quizAttempts,
    gameSessions,
    simulationEvents,
    learningEventCount,
    assignmentEvidence,
    completionRate,
    riskProfile,
    trainingEvidence,
    departmentCoverage,
    riskReductionTrend,
    riskReduction,
    readinessScore
  };
}

export function buildTrainingEvidence({
  assignments,
  assignmentCount,
  completedAssignmentCount
}: {
  assignments: Array<{
    completedAt: Date | null;
    campaign: { dueDate: Date | null; contentModule: { topic: string } | null };
    quizAttempts: Array<{ score: number; passed: boolean }>;
    user: { departmentId: string | null };
  }>;
  assignmentCount: number;
  completedAssignmentCount: number;
}) {
  const latestQuizAttempts = assignments.flatMap((assignment) => assignment.quizAttempts.slice(0, 1));
  const overdue = assignments.filter(
    (assignment) =>
      !assignment.completedAt &&
      assignment.campaign.dueDate &&
      assignment.campaign.dueDate.getTime() < Date.now()
  ).length;
  const departmentsCovered = new Set(
    assignments.map((assignment) => assignment.user.departmentId ?? "unassigned")
  ).size;
  const topicsCovered = new Set(
    assignments.map((assignment) => assignment.campaign.contentModule?.topic ?? "General Awareness")
  ).size;

  return {
    assigned: assignmentCount,
    completed: completedAssignmentCount,
    overdue,
    completionRate: assignmentCount === 0 ? 0 : Math.round((completedAssignmentCount / assignmentCount) * 100),
    departmentsCovered,
    topicsCovered,
    quizAttempts: latestQuizAttempts.length,
    quizPassRate:
      latestQuizAttempts.length === 0
        ? 0
        : Math.round((latestQuizAttempts.filter((attempt) => attempt.passed).length / latestQuizAttempts.length) * 100),
    averageQuizScore:
      latestQuizAttempts.length === 0
        ? null
        : Math.round(latestQuizAttempts.reduce((total, attempt) => total + attempt.score, 0) / latestQuizAttempts.length)
  };
}

export function buildComplianceRiskTrend({
  assessmentResults,
  quizAttempts,
  gameSessions
}: {
  assessmentResults: Array<{ score: number; createdAt: Date }>;
  quizAttempts: Array<{ score: number; createdAt: Date }>;
  gameSessions: Array<{ outcome: string; stars: number; completedAt: Date | null }>;
}) {
  const buckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    date.setMonth(date.getMonth() - (5 - index));
    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleString("en", { month: "short" }),
      values: [] as number[]
    };
  });
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  for (const result of assessmentResults) {
    const bucket = bucketByKey.get(monthKey(result.createdAt));
    if (bucket) bucket.values.push(Math.max(0, Math.min(100, 100 - result.score)));
  }

  for (const attempt of quizAttempts) {
    const bucket = bucketByKey.get(monthKey(attempt.createdAt));
    if (bucket) bucket.values.push(Math.max(0, Math.min(100, 100 - attempt.score)));
  }

  for (const session of gameSessions) {
    if (!session.completedAt) continue;
    const bucket = bucketByKey.get(monthKey(session.completedAt));
    if (!bucket) continue;
    const gameRisk = session.outcome === "PASSED" ? Math.max(10, 55 - session.stars * 12) : 72;
    bucket.values.push(gameRisk);
  }

  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    riskScore:
      bucket.values.length === 0
        ? null
        : Math.round(bucket.values.reduce((total, value) => total + value, 0) / bucket.values.length),
    evidenceCount: bucket.values.length
  }));
}

export function buildDepartmentCoverage({
  departments,
  assignments,
  riskScores
}: {
  departments: Array<{ id: string; name: string; _count: { users: number } }>;
  assignments: Array<{
    completedAt: Date | null;
    quizAttempts: Array<{ score: number; passed: boolean }>;
    user: { departmentId: string | null; department: { id: string; name: string } | null };
  }>;
  riskScores: Array<{ score: number; user?: { departmentId: string | null; department: { id: string; name: string } | null } }>;
}) {
  const stats = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      users: number;
      assigned: number;
      completed: number;
      quizScores: number[];
      riskScores: number[];
    }
  >();

  for (const department of departments) {
    stats.set(department.id, {
      departmentId: department.id,
      department: department.name,
      users: department._count.users,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    });
  }

  for (const assignment of assignments) {
    const departmentId = assignment.user.departmentId ?? "unassigned";
    const current = stats.get(departmentId) ?? {
      departmentId: assignment.user.departmentId,
      department: assignment.user.department?.name ?? "Unassigned",
      users: 0,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    };

    current.assigned += 1;
    current.completed += assignment.completedAt ? 1 : 0;
    const latestQuiz = assignment.quizAttempts[0];
    if (latestQuiz) current.quizScores.push(latestQuiz.score);
    stats.set(departmentId, current);
  }

  for (const riskScore of riskScores) {
    const departmentId = riskScore.user?.departmentId ?? "unassigned";
    const current = stats.get(departmentId) ?? {
      departmentId: riskScore.user?.departmentId ?? null,
      department: riskScore.user?.department?.name ?? "Unassigned",
      users: 0,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    };
    current.riskScores.push(riskScore.score);
    stats.set(departmentId, current);
  }

  return Array.from(stats.values())
    .map((department) => ({
      departmentId: department.departmentId,
      department: department.department,
      users: department.users,
      assigned: department.assigned,
      completed: department.completed,
      completionRate:
        department.assigned === 0 ? 0 : Math.round((department.completed / department.assigned) * 100),
      averageQuizScore:
        department.quizScores.length === 0
          ? null
          : Math.round(department.quizScores.reduce((total, score) => total + score, 0) / department.quizScores.length),
      averageRisk:
        department.riskScores.length === 0
          ? null
          : Math.round(department.riskScores.reduce((total, score) => total + score, 0) / department.riskScores.length)
    }))
    .sort((left, right) => right.assigned - left.assigned || left.department.localeCompare(right.department));
}

function monthKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}
