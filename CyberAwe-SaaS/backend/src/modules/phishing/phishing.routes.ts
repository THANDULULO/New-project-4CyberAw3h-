import { Router } from "express";

export const phishingRouter = Router();

phishingRouter.get("/simulations", (request, response) => {
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Phishing simulation endpoint scaffold."
  });
});

