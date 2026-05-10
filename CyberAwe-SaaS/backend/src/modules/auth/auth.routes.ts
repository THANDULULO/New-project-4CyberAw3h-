import { Router } from "express";
import { ZodError } from "zod";
import { login, loginSchema } from "./auth.service.js";

export const authRouter = Router();

authRouter.post("/login", async (request, response, next) => {
  try {
    const input = loginSchema.parse({
      tenantSlug: request.body.tenantSlug ?? request.tenant?.slug,
      email: request.body.email,
      password: request.body.password
    });

    const result = await login(input);

    if (!result.ok) {
      response.status(401).json({ message: result.reason });
      return;
    }

    response.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({
        message: "Invalid login request.",
        issues: error.issues
      });
      return;
    }

    next(error);
  }
});

authRouter.post("/logout", (_request, response) => {
  response.json({ message: "Client token discarded. Refresh-token revocation will be added next." });
});
