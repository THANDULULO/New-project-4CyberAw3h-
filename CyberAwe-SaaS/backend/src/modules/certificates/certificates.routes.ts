import { Router } from "express";
import { Role } from "@prisma/client";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { sendPdfBuffer } from "../shared/reportPdfKit.js";
import {
  getCertificatePdf,
  issueCertificates,
  issueCertificatesSchema,
  listCertificatesForTenant,
  listCertificatesForUser,
  previewCertificateEligibility
} from "./certificates.service.js";

export const certificatesRouter = Router();

certificatesRouter.use(requireAuth);

certificatesRouter.get("/mine", async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const certificates = await listCertificatesForUser(auth.tenantId, auth.userId);
    response.json({ certificates });
  } catch (error) {
    next(error);
  }
});

certificatesRouter.get("/", requirePermission("certificates.read"), async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const certificates = await listCertificatesForTenant(auth.tenantId);
    response.json({ certificates });
  } catch (error) {
    next(error);
  }
});

certificatesRouter.post("/preview", requirePermission("certificates.issue"), async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = issueCertificatesSchema.parse(request.body);
    const preview = await previewCertificateEligibility({
      tenantId: auth.tenantId,
      programmeLabel: input.programmeLabel,
      topNPerDepartment: input.topNPerDepartment,
      riskThresholdPercent: input.riskThresholdPercent
    });

    response.json(preview);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid certificate run.", issues: error.issues });
      return;
    }

    next(error);
  }
});

certificatesRouter.post("/issue", requirePermission("certificates.issue"), async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = issueCertificatesSchema.parse(request.body);
    const result = await issueCertificates({
      tenantId: auth.tenantId,
      issuedById: auth.userId,
      programmeLabel: input.programmeLabel,
      topNPerDepartment: input.topNPerDepartment,
      riskThresholdPercent: input.riskThresholdPercent
    });

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "CERTIFICATES_ISSUED",
      targetType: "Certificate",
      targetId: input.programmeLabel,
      outcome: result.emailFailures.length ? "FAILURE" : "SUCCESS",
      reason: result.emailFailures.length ? `${result.emailFailures.length} certificate email(s) failed to send.` : null,
      metadata: result
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid certificate run.", issues: error.issues });
      return;
    }

    next(error);
  }
});

certificatesRouter.get("/:certificateId/download", async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await getCertificatePdf(auth.tenantId, request.params.certificateId);
    if (!result) {
      response.status(404).json({ message: "Certificate not found." });
      return;
    }

    const isOwnCertificate = result.certificate.userId === auth.userId;
    const isTenantAdmin = auth.roles.includes(Role.TENANT_ADMIN) || auth.roles.includes(Role.PLATFORM_OWNER);
    if (!isOwnCertificate && !isTenantAdmin) {
      response.status(403).json({ message: "You do not have permission to view this certificate." });
      return;
    }

    sendPdfBuffer(response, result.pdf, `${result.certificate.programmeLabel.replace(/[^a-z0-9]+/gi, "-")}-certificate`);
  } catch (error) {
    next(error);
  }
});
