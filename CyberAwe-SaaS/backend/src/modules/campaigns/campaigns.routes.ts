import { Router } from "express";

export const campaignsRouter = Router();

campaignsRouter.get("/", (request, response) => {
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Mandatory training campaign endpoint scaffold."
  });
});

