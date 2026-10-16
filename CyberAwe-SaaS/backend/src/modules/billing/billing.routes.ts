import { Router } from "express";
import { z, ZodError } from "zod";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import {
  createCheckoutSession,
  getAdminBillingOverview,
  getPlatformBillingOverview,
  handleStripeWebhook
} from "./billing.service.js";

export const billingRouter = Router();

// Stripe webhook — must use raw body captured before json() middleware
billingRouter.post(
  "/webhook",
  async (request, response, next) => {
    try {
      const signature = request.header("stripe-signature");
      if (!signature) {
        response.status(400).json({ message: "Missing stripe-signature header." });
        return;
      }
      const result = await handleStripeWebhook(request.body as Buffer, signature);
      response.json(result);
    } catch (error) {
      next(error);
    }
  }
);

// Tenant admin: view their billing plan and usage
billingRouter.get(
  "/admin/overview",
  requireAuth,
  requirePermission("billing.read"),
  async (request, response, next) => {
    try {
      const overview = await getAdminBillingOverview(request.auth!.tenantId);
      response.json(overview);
    } catch (error) {
      next(error);
    }
  }
);

// Tenant admin: start Stripe checkout to upgrade plan
billingRouter.post(
  "/admin/checkout",
  requireAuth,
  requirePermission("billing.manage"),
  async (request, response, next) => {
    try {
      const { plan, billingInterval, successUrl, cancelUrl } = z
        .object({
          plan: z.enum(["STARTER", "PROFESSIONAL", "ENTERPRISE"]),
          billingInterval: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
          successUrl: z.string().url(),
          cancelUrl: z.string().url()
        })
        .parse(request.body);

      if (!env.stripeSecretKey) {
        response.status(503).json({ message: "Payment processing is not yet configured." });
        return;
      }

      const result = await createCheckoutSession(
        request.auth!.tenantId,
        plan,
        billingInterval,
        successUrl,
        cancelUrl
      );
      response.json(result);
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid checkout request.", issues: error.issues });
        return;
      }
      next(error);
    }
  }
);

// Platform owner: full revenue dashboard across all tenants
billingRouter.get(
  "/platform/overview",
  requireAuth,
  requirePermission("platform.tenants.read"),
  async (_request, response, next) => {
    try {
      const overview = await getPlatformBillingOverview();
      response.json(overview);
    } catch (error) {
      next(error);
    }
  }
);
