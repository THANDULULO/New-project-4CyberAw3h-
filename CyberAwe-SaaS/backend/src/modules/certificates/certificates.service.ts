import { Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { computeAverageRisk } from "../users/users.service.js";
import { sendNotificationEmail } from "../notifications/email.service.js";
import { renderCertificatePdf } from "./certificatePdfKit.js";

export const issueCertificatesSchema = z.object({
  programmeLabel: z.string().trim().min(3).max(120),
  topNPerDepartment: z.number().int().min(1).max(50)
});

type EligibleLearner = {
  id: string;
  email: string;
  displayName: string;
  averageRisk: number;
  departmentName: string;
  departmentRank: number;
};

const UNASSIGNED_DEPARTMENT_LABEL = "Unassigned";

// Ranks every active learner within their own department by average risk
// score (lowest = best) and keeps only the top N per department - a flat
// percentage threshold let a department with uniformly risky topics end up
// with zero recipients while an easy department handed out certificates to
// everyone, which isn't a fair way to recognize improvement. A learner who
// hasn't completed a baseline yet (no risk score at all) can't be ranked and
// is excluded, same as before.
async function findEligibleLearners(tenantId: string, topN: number): Promise<EligibleLearner[]> {
  const learners = await prisma.user.findMany({
    where: {
      tenantId,
      status: UserStatus.ACTIVE,
      roleAssignments: { some: { role: Role.LEARNER } }
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      riskScores: { select: { score: true } },
      department: { select: { name: true } }
    }
  });

  const byDepartment = new Map<string, Array<{ id: string; email: string; displayName: string; averageRisk: number }>>();
  for (const learner of learners) {
    const averageRisk = computeAverageRisk(learner.riskScores);
    if (averageRisk === null) continue;

    const departmentName = learner.department?.name ?? UNASSIGNED_DEPARTMENT_LABEL;
    const group = byDepartment.get(departmentName);
    const entry = { id: learner.id, email: learner.email, displayName: learner.displayName, averageRisk };
    if (group) group.push(entry);
    else byDepartment.set(departmentName, [entry]);
  }

  const eligible: EligibleLearner[] = [];
  for (const [departmentName, group] of byDepartment) {
    const ranked = [...group].sort((a, b) => a.averageRisk - b.averageRisk);
    ranked.slice(0, topN).forEach((learner, index) => {
      eligible.push({ ...learner, departmentName, departmentRank: index + 1 });
    });
  }

  return eligible;
}

export async function previewCertificateEligibility({
  tenantId,
  programmeLabel,
  topNPerDepartment
}: {
  tenantId: string;
  programmeLabel: string;
  topNPerDepartment: number;
}) {
  const eligible = await findEligibleLearners(tenantId, topNPerDepartment);
  const alreadyIssued = eligible.length
    ? await prisma.certificate.findMany({
        where: { tenantId, programmeLabel, userId: { in: eligible.map((learner) => learner.id) } },
        select: { userId: true }
      })
    : [];
  const alreadyIssuedIds = new Set(alreadyIssued.map((row) => row.userId));
  const departmentCount = new Set(eligible.map((learner) => learner.departmentName)).size;

  return {
    programmeLabel,
    topNPerDepartment,
    eligibleCount: eligible.length,
    newRecipientCount: eligible.filter((learner) => !alreadyIssuedIds.has(learner.id)).length,
    alreadyIssuedCount: alreadyIssuedIds.size,
    departmentCount
  };
}

export async function issueCertificates({
  tenantId,
  issuedById,
  programmeLabel,
  topNPerDepartment
}: {
  tenantId: string;
  issuedById: string;
  programmeLabel: string;
  topNPerDepartment: number;
}) {
  const [tenant, issuer, eligible] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId }, include: { branding: true } }),
    prisma.user.findUnique({ where: { id: issuedById }, select: { displayName: true } }),
    findEligibleLearners(tenantId, topNPerDepartment)
  ]);

  if (!tenant) {
    throw new Error("Tenant not found.");
  }

  const existingCertificates = eligible.length
    ? await prisma.certificate.findMany({
        where: { tenantId, programmeLabel, userId: { in: eligible.map((learner) => learner.id) } },
        select: { userId: true }
      })
    : [];
  const alreadyIssuedIds = new Set(existingCertificates.map((row) => row.userId));
  const newRecipients = eligible.filter((learner) => !alreadyIssuedIds.has(learner.id));

  const branding = tenant.branding;
  const signerName = branding?.signerName || issuer?.displayName || "Tenant Administrator";
  const signerTitle = branding?.signerTitle || "Tenant Administrator";
  const cosignerName = branding?.cosignerName || "CyberAw3h Certification Team";
  const cosignerTitle = branding?.cosignerTitle || "Issued on behalf of the CyberAw3h Platform";

  const issued: Array<{ userId: string; email: string }> = [];
  const emailFailures: Array<{ userId: string; email: string; reason: string }> = [];

  for (const learner of newRecipients) {
    const certificate = await prisma.certificate.create({
      data: {
        tenantId,
        userId: learner.id,
        programmeLabel,
        riskScoreAtIssue: learner.averageRisk,
        departmentRankAtIssue: learner.departmentRank,
        topNPerDepartment,
        issuedById
      }
    });

    issued.push({ userId: learner.id, email: learner.email });

    // Best-effort, same pattern as welcome emails elsewhere in this codebase:
    // the certificate record already exists and is re-downloadable in-app
    // regardless of whether this particular send succeeds.
    try {
      const pdf = await renderCertificatePdf({
        recipientName: learner.displayName,
        tenantName: tenant.name,
        programmeLabel,
        riskScoreAtIssue: learner.averageRisk,
        departmentName: learner.departmentName,
        departmentRank: learner.departmentRank,
        topNPerDepartment,
        issuedAt: certificate.createdAt,
        certificateId: certificate.id,
        primaryColor: branding?.primaryColor ?? "#105c6e",
        accentColor: branding?.accentColor ?? "#f0b429",
        tenantLogoUrl: branding?.logoUrl ?? null,
        signatureUrl: branding?.signatureUrl ?? null,
        signerName,
        signerTitle,
        cosignerName,
        cosignerTitle
      });

      await sendNotificationEmail({
        to: learner.email,
        displayName: learner.displayName,
        title: `Your ${programmeLabel} certificate has arrived`,
        message:
          `Congratulations! You ranked #${learner.departmentRank} in ${learner.departmentName} for cybersecurity ` +
          `risk awareness during the ${programmeLabel}, and a Certificate of Achievement is attached to this ` +
          "email. You can also re-download it anytime from your CyberAw3h profile.",
        targetUrl: "/app/profile",
        attachments: [{ name: `${programmeLabel.replace(/[^a-z0-9]+/gi, "-")}-certificate.pdf`, content: pdf }]
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown email delivery error.";
      logger.warn({ err: error, userId: learner.id, certificateId: certificate.id }, "Failed to email certificate to learner");
      emailFailures.push({ userId: learner.id, email: learner.email, reason });
    }
  }

  return {
    programmeLabel,
    topNPerDepartment,
    eligibleCount: eligible.length,
    alreadyIssuedCount: alreadyIssuedIds.size,
    issuedCount: issued.length,
    emailFailures
  };
}

export async function listCertificatesForTenant(tenantId: string) {
  return prisma.certificate.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { displayName: true, email: true } },
      issuedBy: { select: { displayName: true } }
    }
  });
}

export async function listCertificatesForUser(tenantId: string, userId: string) {
  return prisma.certificate.findMany({
    where: { tenantId, userId },
    orderBy: { createdAt: "desc" }
  });
}

export async function getCertificatePdf(tenantId: string, certificateId: string) {
  const certificate = await prisma.certificate.findFirst({
    where: { id: certificateId, tenantId },
    include: { user: { select: { displayName: true, department: { select: { name: true } } } } }
  });
  if (!certificate) return null;

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, include: { branding: true } });
  if (!tenant) return null;

  const branding = tenant.branding;
  const pdf = await renderCertificatePdf({
    recipientName: certificate.user.displayName,
    tenantName: tenant.name,
    programmeLabel: certificate.programmeLabel,
    riskScoreAtIssue: certificate.riskScoreAtIssue,
    departmentName: certificate.user.department?.name ?? UNASSIGNED_DEPARTMENT_LABEL,
    departmentRank: certificate.departmentRankAtIssue,
    topNPerDepartment: certificate.topNPerDepartment,
    issuedAt: certificate.createdAt,
    certificateId: certificate.id,
    primaryColor: branding?.primaryColor ?? "#105c6e",
    accentColor: branding?.accentColor ?? "#f0b429",
    tenantLogoUrl: branding?.logoUrl ?? null,
    signatureUrl: branding?.signatureUrl ?? null,
    signerName: branding?.signerName || "Tenant Administrator",
    signerTitle: branding?.signerTitle || "Tenant Administrator",
    cosignerName: branding?.cosignerName || "CyberAw3h Certification Team",
    cosignerTitle: branding?.cosignerTitle || "Issued on behalf of the CyberAw3h Platform"
  });

  return { certificate, pdf };
}
