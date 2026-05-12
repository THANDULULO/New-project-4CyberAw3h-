import { prisma } from "../../config/prisma.js";

export async function getMyTrainingAssignments(tenantId: string, userId: string) {
  const assignments = await prisma.campaignAssignment.findMany({
    where: {
      tenantId,
      userId
    },
    orderBy: { assignedAt: "desc" },
    include: {
      campaign: {
        include: {
          contentModule: true
        }
      }
    }
  });

  return assignments;
}

export async function completeTrainingAssignment({
  tenantId,
  userId,
  assignmentId
}: {
  tenantId: string;
  userId: string;
  assignmentId: string;
}) {
  const assignment = await prisma.campaignAssignment.findFirst({
    where: {
      id: assignmentId,
      tenantId,
      userId
    }
  });

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const updatedAssignment = await prisma.campaignAssignment.update({
    where: { id: assignment.id },
    data: { completedAt: assignment.completedAt ?? new Date() },
    include: {
      campaign: {
        include: {
          contentModule: true
        }
      }
    }
  });

  return { ok: true as const, assignment: updatedAssignment };
}
